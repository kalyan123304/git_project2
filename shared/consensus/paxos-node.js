/**
 * NEXUSDIST - Multi-Paxos Consensus Protocol Engine
 * Implements Proposer, Acceptor, and Learner roles for distributed state machine replication.
 * Handles ballot numbering, Phase 1 (Prepare/Promise), Phase 2 (Propose/Accept),
 * log catch-up, and leader election through ballot preemption.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

class BallotNumber {
  constructor(proposalNumber, nodeId) {
    this.proposalNumber = proposalNumber || 0;
    this.nodeId = nodeId;
  }

  isGreaterThan(other) {
    if (!other) return true;
    if (this.proposalNumber > other.proposalNumber) return true;
    if (this.proposalNumber < other.proposalNumber) return false;
    return this.nodeId > other.nodeId;
  }

  isEquals(other) {
    if (!other) return false;
    return this.proposalNumber === other.proposalNumber && this.nodeId === other.nodeId;
  }

  toString() {
    return `${this.proposalNumber}.${this.nodeId}`;
  }

  static fromString(str) {
    if (!str) return null;
    const parts = str.split('.');
    return new BallotNumber(parseInt(parts[0], 10), parts[1]);
  }
}

class PaxosLogEntry {
  constructor(slot, ballot, command) {
    this.slot = slot;
    this.ballot = ballot; // BallotNumber
    this.command = command;
    this.accepted = false;
    this.committed = false;
  }
}

class PaxosNode {
  constructor(nodeId, clusterPeers = [], options = {}) {
    this.nodeId = nodeId;
    this.peers = clusterPeers.filter(p => p !== nodeId);
    this.logger = getLogger(`paxos:${nodeId}`);

    this.quorumSize = Math.floor((this.peers.length + 1) / 2) + 1;
    this.proposalCounter = 0;
    this.currentLeader = null;
    this.isLeader = false;

    // Acceptor State
    this.promisedBallots = new Map(); // slot -> highest promised BallotNumber
    this.acceptedEntries = new Map(); // slot -> PaxosLogEntry

    // Proposer State
    this.preparedBallots = new Map(); // slot -> active BallotNumber
    this.promiseAcks = new Map();    // slot -> Map(peerId -> promiseResponse)
    this.acceptAcks = new Map();     // slot -> Map(peerId -> acceptResponse)

    // Replicated State Machine Log
    this.log = new Map(); // slot -> PaxosLogEntry
    this.firstUncommittedSlot = 1;
    this.stateMachine = new Map(); // key -> value

    // RPC Transport Callback (injected by cluster coordinator or network layer)
    this.sendRpc = options.sendRpc || (async () => { throw new Error('sendRpc transport not configured'); });
  }

  _nextBallot() {
    this.proposalCounter++;
    return new BallotNumber(this.proposalCounter, this.nodeId);
  }

  /**
   * Phase 1a: Proposer prepares a slot with a new ballot
   */
  async prepare(slot) {
    const ballot = this._nextBallot();
    this.preparedBallots.set(slot, ballot);
    this.promiseAcks.set(slot, new Map());

    // Local accept promise
    const localPromise = this.handlePrepareRPC({
      slot,
      ballot: ballot.toString(),
      from: this.nodeId
    });

    if (localPromise.promised) {
      this.promiseAcks.get(slot).set(this.nodeId, localPromise);
    }

    const promises = this.peers.map(async (peerId) => {
      try {
        const response = await this.sendRpc(peerId, 'PAXOS_PREPARE', {
          slot,
          ballot: ballot.toString(),
          from: this.nodeId
        });

        if (response && response.promised) {
          this.promiseAcks.get(slot).set(peerId, response);
        }
      } catch (err) {
        this.logger.debug(`Failed to send prepare to ${peerId}: ${err.message}`);
      }
    });

    await Promise.all(promises);

    const acks = this.promiseAcks.get(slot);
    if (acks.size >= this.quorumSize) {
      this.logger.info(`Slot ${slot} reached prepare quorum (${acks.size}/${this.quorumSize}) for ballot ${ballot.toString()}`);
      return { success: true, ballot, acks: Array.from(acks.values()) };
    }

    return { success: false, reason: 'Quorum not reached' };
  }

  /**
   * Phase 1b: Acceptor handles incoming Prepare RPC
   */
  handlePrepareRPC(payload) {
    const { slot, ballot: ballotStr, from } = payload;
    const ballot = BallotNumber.fromString(ballotStr);

    const highestPromised = this.promisedBallots.get(slot);
    if (highestPromised && highestPromised.isGreaterThan(ballot)) {
      return {
        promised: false,
        slot,
        currentBallot: highestPromised.toString(),
        from: this.nodeId
      };
    }

    this.promisedBallots.set(slot, ballot);
    const accepted = this.acceptedEntries.get(slot);

    return {
      promised: true,
      slot,
      acceptedBallot: accepted && accepted.ballot ? accepted.ballot.toString() : null,
      acceptedCommand: accepted ? accepted.command : null,
      from: this.nodeId
    };
  }

  /**
   * Phase 2a: Proposer proposes a command for slot
   */
  async propose(slot, command) {
    const prepResult = await this.prepare(slot);
    if (!prepResult.success) {
      throw new Error(`Prepare phase failed for slot ${slot}: ${prepResult.reason}`);
    }

    const ballot = prepResult.ballot;
    let chosenCommand = command;

    // Highest ballot accepted command from promises takes precedence (Paxos consensus rule)
    let highestAcceptedBallot = null;
    for (const ack of prepResult.acks) {
      if (ack.acceptedBallot && ack.acceptedCommand) {
        const accB = BallotNumber.fromString(ack.acceptedBallot);
        if (!highestAcceptedBallot || accB.isGreaterThan(highestAcceptedBallot)) {
          highestAcceptedBallot = accB;
          chosenCommand = ack.acceptedCommand;
        }
      }
    }

    this.acceptAcks.set(slot, new Map());

    // Local accept
    const localAccept = this.handleAcceptRPC({
      slot,
      ballot: ballot.toString(),
      command: chosenCommand,
      from: this.nodeId
    });

    if (localAccept.accepted) {
      this.acceptAcks.get(slot).set(this.nodeId, localAccept);
    }

    const acceptPromises = this.peers.map(async (peerId) => {
      try {
        const response = await this.sendRpc(peerId, 'PAXOS_ACCEPT', {
          slot,
          ballot: ballot.toString(),
          command: chosenCommand,
          from: this.nodeId
        });

        if (response && response.accepted) {
          this.acceptAcks.get(slot).set(peerId, response);
        }
      } catch (err) {
        this.logger.debug(`Failed to send accept to ${peerId}: ${err.message}`);
      }
    });

    await Promise.all(acceptPromises);

    const acks = this.acceptAcks.get(slot);
    if (acks.size >= this.quorumSize) {
      // Phase 3: Commit and broadcast decision
      await this.commit(slot, ballot, chosenCommand);
      return { success: true, slot, command: chosenCommand };
    }

    throw new Error(`Accept quorum not reached for slot ${slot}`);
  }

  /**
   * Phase 2b: Acceptor handles incoming Accept RPC
   */
  handleAcceptRPC(payload) {
    const { slot, ballot: ballotStr, command } = payload;
    const ballot = BallotNumber.fromString(ballotStr);

    const promised = this.promisedBallots.get(slot);
    if (promised && promised.isGreaterThan(ballot)) {
      return {
        accepted: false,
        slot,
        currentBallot: promised.toString(),
        from: this.nodeId
      };
    }

    this.promisedBallots.set(slot, ballot);
    const entry = new PaxosLogEntry(slot, ballot, command);
    entry.accepted = true;
    this.acceptedEntries.set(slot, entry);

    return {
      accepted: true,
      slot,
      ballot: ballot.toString(),
      from: this.nodeId
    };
  }

  /**
   * Phase 3: Commit decision and apply to state machine
   */
  async commit(slot, ballot, command) {
    const entry = new PaxosLogEntry(slot, ballot, command);
    entry.accepted = true;
    entry.committed = true;
    this.log.set(slot, entry);

    this._applyCommittedSlots();

    // Broadcast commit to peers asynchronously
    this.peers.forEach(peerId => {
      this.sendRpc(peerId, 'PAXOS_COMMIT', {
        slot,
        ballot: ballot.toString(),
        command,
        from: this.nodeId
      }).catch(() => {});
    });
  }

  handleCommitRPC(payload) {
    const { slot, ballot: ballotStr, command } = payload;
    const ballot = BallotNumber.fromString(ballotStr);

    const entry = new PaxosLogEntry(slot, ballot, command);
    entry.accepted = true;
    entry.committed = true;
    this.log.set(slot, entry);

    this._applyCommittedSlots();
    return { committed: true, slot, from: this.nodeId };
  }

  _applyCommittedSlots() {
    while (this.log.has(this.firstUncommittedSlot)) {
      const entry = this.log.get(this.firstUncommittedSlot);
      if (!entry.committed) break;

      this._executeStateMachineCommand(entry.command);
      this.firstUncommittedSlot++;
    }
  }

  _executeStateMachineCommand(command) {
    if (!command || !command.op) return;

    if (command.op === 'SET') {
      this.stateMachine.set(command.key, command.value);
    } else if (command.op === 'DELETE') {
      this.stateMachine.delete(command.key);
    }
  }

  get(key) {
    return this.stateMachine.get(key);
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      firstUncommittedSlot: this.firstUncommittedSlot,
      totalCommittedSlots: this.firstUncommittedSlot - 1,
      stateMachineSize: this.stateMachine.size,
      stateMachine: Object.fromEntries(this.stateMachine),
      quorumSize: this.quorumSize
    };
  }
}

module.exports = {
  BallotNumber,
  PaxosLogEntry,
  PaxosNode
};
