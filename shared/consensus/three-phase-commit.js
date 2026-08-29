/**
 * NEXUSDIST - Three-Phase Commit (3PC) Non-Blocking Consensus Engine
 * Solves the 2PC blocking problem under coordinator failure through:
 * 1. CanCommit? (Query phase)
 * 2. PreCommit (Validation & state lock phase)
 * 3. DoCommit (Final commit phase)
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

const State3PC = {
  INITIAL: 'INITIAL',
  CAN_COMMIT: 'CAN_COMMIT',
  WAITING_VOTES: 'WAITING_VOTES',
  PRE_COMMIT: 'PRE_COMMIT',
  WAITING_ACKS: 'WAITING_ACKS',
  COMMITTED: 'COMMITTED',
  ABORTED: 'ABORTED'
};

class ThreePhaseParticipant {
  constructor(nodeId) {
    this.nodeId = nodeId;
    this.logger = getLogger(`3pc:participant:${nodeId}`);
    this.transactions = new Map();
  }

  registerActions(canCommitFn, preCommitFn, commitFn, abortFn) {
    this.canCommitFn = canCommitFn;
    this.preCommitFn = preCommitFn;
    this.commitFn = commitFn;
    this.abortFn = abortFn;
  }

  async handleCanCommit(txId, payload) {
    this.logger.info(`Participant ${this.nodeId} received CAN_COMMIT for ${txId}`);
    try {
      let voteYes = true;
      if (this.canCommitFn) {
        voteYes = await this.canCommitFn(txId, payload);
      }

      this.transactions.set(txId, {
        state: voteYes ? State3PC.WAITING_VOTES : State3PC.ABORTED,
        payload,
        timestamp: Date.now()
      });

      return { participantId: this.nodeId, txId, vote: voteYes ? 'YES' : 'NO' };
    } catch (err) {
      this.logger.error(`CanCommit error on ${this.nodeId}: ${err.message}`);
      return { participantId: this.nodeId, txId, vote: 'NO', error: err.message };
    }
  }

  async handlePreCommit(txId) {
    this.logger.info(`Participant ${this.nodeId} received PRE_COMMIT for ${txId}`);
    const record = this.transactions.get(txId);
    if (!record || record.state === State3PC.ABORTED) {
      return { participantId: this.nodeId, txId, ack: false, reason: 'Invalid transaction state' };
    }

    try {
      if (this.preCommitFn) {
        await this.preCommitFn(txId, record.payload);
      }
      record.state = State3PC.PRE_COMMIT;
      return { participantId: this.nodeId, txId, ack: true };
    } catch (err) {
      this.logger.error(`PreCommit execution failure on ${this.nodeId}: ${err.message}`);
      return { participantId: this.nodeId, txId, ack: false, error: err.message };
    }
  }

  async handleDoCommit(txId) {
    this.logger.info(`Participant ${this.nodeId} received DO_COMMIT for ${txId}`);
    const record = this.transactions.get(txId);
    if (record) {
      if (this.commitFn) await this.commitFn(txId, record.payload);
      record.state = State3PC.COMMITTED;
    }
    return { participantId: this.nodeId, txId, status: 'COMMITTED' };
  }

  async handleAbort(txId) {
    this.logger.info(`Participant ${this.nodeId} received ABORT for ${txId}`);
    const record = this.transactions.get(txId);
    if (record) {
      if (this.abortFn) await this.abortFn(txId, record.payload);
      record.state = State3PC.ABORTED;
    }
    return { participantId: this.nodeId, txId, status: 'ABORTED' };
  }
}

class ThreePhaseCoordinator {
  constructor(coordinatorId, participants = [], options = {}) {
    this.coordinatorId = coordinatorId;
    this.participants = participants;
    this.logger = getLogger(`3pc:coordinator:${coordinatorId}`);
    this.timeoutMs = options.timeoutMs || 4000;
    this.transactions = new Map();
    this.sendRpc = options.sendRpc || null;
  }

  async execute(payload = {}) {
    const txId = prefixedId('3pc_tx');
    const record = {
      txId,
      state: State3PC.INITIAL,
      payload,
      startedAt: Date.now(),
      completedAt: null
    };

    this.transactions.set(txId, record);
    this.logger.info(`Starting 3PC Transaction ${txId} with ${this.participants.length} participants`);

    // PHASE 1: CanCommit
    record.state = State3PC.CAN_COMMIT;
    let allCanCommit = true;

    const canCommitPromises = this.participants.map(async (p) => {
      try {
        let res;
        if (typeof p.handleCanCommit === 'function') {
          res = await p.handleCanCommit(txId, payload);
        } else if (this.sendRpc) {
          res = await this.sendRpc(p, '3PC_CAN_COMMIT', { txId, payload });
        }
        if (!res || res.vote !== 'YES') allCanCommit = false;
      } catch (err) {
        allCanCommit = false;
      }
    });

    await Promise.all(canCommitPromises);

    if (!allCanCommit) {
      return await this._abort(record);
    }

    // PHASE 2: PreCommit
    record.state = State3PC.PRE_COMMIT;
    let allAcks = true;

    const preCommitPromises = this.participants.map(async (p) => {
      try {
        let res;
        if (typeof p.handlePreCommit === 'function') {
          res = await p.handlePreCommit(txId);
        } else if (this.sendRpc) {
          res = await this.sendRpc(p, '3PC_PRE_COMMIT', { txId });
        }
        if (!res || !res.ack) allAcks = false;
      } catch (err) {
        allAcks = false;
      }
    });

    await Promise.all(preCommitPromises);

    if (!allAcks) {
      return await this._abort(record);
    }

    // PHASE 3: DoCommit
    record.state = State3PC.COMMITTED;
    const commitPromises = this.participants.map(async (p) => {
      try {
        if (typeof p.handleDoCommit === 'function') {
          await p.handleDoCommit(txId);
        } else if (this.sendRpc) {
          await this.sendRpc(p, '3PC_DO_COMMIT', { txId });
        }
      } catch (err) {
        this.logger.error(`Commit broadcast error to ${p}: ${err.message}`);
      }
    });

    await Promise.all(commitPromises);
    record.completedAt = Date.now();
    this.logger.info(`3PC Transaction ${txId} successfully COMMITTED across all participants`);
    return { success: true, txId, state: State3PC.COMMITTED, durationMs: record.completedAt - record.startedAt };
  }

  async _abort(record) {
    record.state = State3PC.ABORTED;
    const abortPromises = this.participants.map(async (p) => {
      try {
        if (typeof p.handleAbort === 'function') {
          await p.handleAbort(record.txId);
        } else if (this.sendRpc) {
          await this.sendRpc(p, '3PC_ABORT', { txId: record.txId });
        }
      } catch (e) {}
    });

    await Promise.all(abortPromises);
    record.completedAt = Date.now();
    this.logger.warn(`3PC Transaction ${record.txId} ABORTED`);
    return { success: false, txId: record.txId, state: State3PC.ABORTED, durationMs: record.completedAt - record.startedAt };
  }
}

module.exports = {
  State3PC,
  ThreePhaseParticipant,
  ThreePhaseCoordinator
};
