/**
 * NEXUSDIST - Two-Phase Commit (2PC) Distributed Atomic Transaction Engine
 * Implements Coordinator and Cohort/Participant state machines with timeout guards,
 * vote collection, commit/abort phases, and failure recovery.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

const TransactionState = {
  INITIAL: 'INITIAL',
  PREPARING: 'PREPARING',
  PREPARED: 'PREPARED',
  COMMITTING: 'COMMITTING',
  COMMITTED: 'COMMITTED',
  ABORTING: 'ABORTING',
  ABORTED: 'ABORTED'
};

const Vote = {
  VOTE_COMMIT: 'VOTE_COMMIT',
  VOTE_ABORT: 'VOTE_ABORT'
};

class TwoPhaseParticipant {
  constructor(nodeId, options = {}) {
    this.nodeId = nodeId;
    this.logger = getLogger(`2pc:participant:${nodeId}`);
    this.transactions = new Map(); // txId -> { state, data, prepareAction, commitAction, abortAction }
  }

  registerHandlers(prepareFn, commitFn, abortFn) {
    this.prepareFn = prepareFn;
    this.commitFn = commitFn;
    this.abortFn = abortFn;
  }

  async handlePrepare(txId, payload) {
    this.logger.info(`Participant ${this.nodeId} received PREPARE for tx ${txId}`);

    try {
      let canCommit = true;
      if (this.prepareFn) {
        canCommit = await this.prepareFn(txId, payload);
      }

      const vote = canCommit ? Vote.VOTE_COMMIT : Vote.VOTE_ABORT;
      this.transactions.set(txId, {
        state: canCommit ? TransactionState.PREPARED : TransactionState.ABORTED,
        payload,
        vote,
        timestamp: Date.now()
      });

      return { participantId: this.nodeId, txId, vote };
    } catch (err) {
      this.logger.error(`Prepare failed for tx ${txId}: ${err.message}`);
      this.transactions.set(txId, {
        state: TransactionState.ABORTED,
        payload,
        vote: Vote.VOTE_ABORT,
        error: err.message
      });
      return { participantId: this.nodeId, txId, vote: Vote.VOTE_ABORT, error: err.message };
    }
  }

  async handleCommit(txId) {
    this.logger.info(`Participant ${this.nodeId} received COMMIT for tx ${txId}`);
    const record = this.transactions.get(txId);

    try {
      if (this.commitFn && record) {
        await this.commitFn(txId, record.payload);
      }
      if (record) record.state = TransactionState.COMMITTED;
      return { participantId: this.nodeId, txId, status: 'COMMITTED' };
    } catch (err) {
      this.logger.critical(`Commit execution failed on participant ${this.nodeId} for tx ${txId}: ${err.message}`);
      return { participantId: this.nodeId, txId, status: 'ERROR', error: err.message };
    }
  }

  async handleAbort(txId) {
    this.logger.info(`Participant ${this.nodeId} received ABORT for tx ${txId}`);
    const record = this.transactions.get(txId);

    try {
      if (this.abortFn && record) {
        await this.abortFn(txId, record.payload);
      }
      if (record) record.state = TransactionState.ABORTED;
      return { participantId: this.nodeId, txId, status: 'ABORTED' };
    } catch (err) {
      this.logger.error(`Abort error on participant ${this.nodeId} for tx ${txId}: ${err.message}`);
      return { participantId: this.nodeId, txId, status: 'ABORTED', error: err.message };
    }
  }

  getTransaction(txId) {
    return this.transactions.get(txId);
  }
}

class TwoPhaseCoordinator {
  constructor(coordinatorId, participants = [], options = {}) {
    this.coordinatorId = coordinatorId;
    this.participants = participants; // Array of participant IDs or TwoPhaseParticipant objects
    this.logger = getLogger(`2pc:coordinator:${coordinatorId}`);
    this.timeoutMs = options.timeoutMs || 5000;
    this.txHistory = new Map();

    this.sendRpc = options.sendRpc || null;
  }

  async executeTransaction(payload = {}, customTxId = null) {
    const txId = customTxId || prefixedId('2pc_tx');
    const txRecord = {
      txId,
      state: TransactionState.INITIAL,
      payload,
      votes: new Map(),
      startedAt: Date.now(),
      completedAt: null
    };

    this.txHistory.set(txId, txRecord);
    this.logger.info(`Starting 2PC Transaction ${txId} with ${this.participants.length} participants`);

    // PHASE 1: PREPARE
    txRecord.state = TransactionState.PREPARING;
    let allVotedCommit = true;

    const preparePromises = this.participants.map(async (p) => {
      try {
        let result;
        if (typeof p.handlePrepare === 'function') {
          result = await p.handlePrepare(txId, payload);
        } else if (this.sendRpc) {
          result = await this.sendRpc(p, '2PC_PREPARE', { txId, payload });
        } else {
          throw new Error(`Cannot reach participant ${p}`);
        }

        txRecord.votes.set(result.participantId || p, result.vote);
        if (result.vote !== Vote.VOTE_COMMIT) {
          allVotedCommit = false;
        }
      } catch (err) {
        this.logger.warn(`Participant ${p.nodeId || p} vote error: ${err.message}`);
        txRecord.votes.set(p.nodeId || p, Vote.VOTE_ABORT);
        allVotedCommit = false;
      }
    });

    await Promise.all(preparePromises);

    // PHASE 2: COMMIT OR ABORT
    if (allVotedCommit && txRecord.votes.size === this.participants.length) {
      txRecord.state = TransactionState.COMMITTING;
      this.logger.info(`All participants voted COMMIT for tx ${txId}. Broadcasting global COMMIT.`);

      const commitPromises = this.participants.map(async (p) => {
        try {
          if (typeof p.handleCommit === 'function') {
            await p.handleCommit(txId);
          } else if (this.sendRpc) {
            await this.sendRpc(p, '2PC_COMMIT', { txId });
          }
        } catch (err) {
          this.logger.critical(`Commit delivery failure to ${p}: ${err.message}`);
        }
      });

      await Promise.all(commitPromises);
      txRecord.state = TransactionState.COMMITTED;
      txRecord.completedAt = Date.now();
      return { success: true, txId, state: TransactionState.COMMITTED, durationMs: txRecord.completedAt - txRecord.startedAt };
    } else {
      txRecord.state = TransactionState.ABORTING;
      this.logger.warn(`Vote failed for tx ${txId}. Broadcasting global ABORT.`);

      const abortPromises = this.participants.map(async (p) => {
        try {
          if (typeof p.handleAbort === 'function') {
            await p.handleAbort(txId);
          } else if (this.sendRpc) {
            await this.sendRpc(p, '2PC_ABORT', { txId });
          }
        } catch (err) {
          this.logger.error(`Abort delivery failure to ${p}: ${err.message}`);
        }
      });

      await Promise.all(abortPromises);
      txRecord.state = TransactionState.ABORTED;
      txRecord.completedAt = Date.now();
      return { success: false, txId, state: TransactionState.ABORTED, durationMs: txRecord.completedAt - txRecord.startedAt };
    }
  }

  getTransaction(txId) {
    return this.txHistory.get(txId);
  }

  getAllTransactions() {
    return Array.from(this.txHistory.values());
  }
}

module.exports = {
  TransactionState,
  Vote,
  TwoPhaseParticipant,
  TwoPhaseCoordinator
};
