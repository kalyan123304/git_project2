/**
 * NEXUSDIST - ZooKeeper Atomic Broadcast (ZAB) Protocol Engine
 * Implements Leader Activation, Fast Leader Election (FLE), Discovery,
 * Synchronization, and Two-Phase Atomic Broadcast with zxid (epoch + counter) ordering.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const EventEmitter = require('events');

class ZXID {
  constructor(epoch = 0, counter = 0) {
    this.epoch = epoch;
    this.counter = counter;
  }

  isGreaterThan(other) {
    if (!other) return true;
    if (this.epoch > other.epoch) return true;
    if (this.epoch < other.epoch) return false;
    return this.counter > other.counter;
  }

  isEquals(other) {
    if (!other) return false;
    return this.epoch === other.epoch && this.counter === other.counter;
  }

  toString() {
    return `0x${this.epoch.toString(16).padStart(8, '0')}${this.counter.toString(16).padStart(8, '0')}`;
  }

  static fromString(str) {
    if (!str || !str.startsWith('0x')) return new ZXID(0, 0);
    const hex = str.slice(2);
    const epochHex = hex.slice(0, 8) || '0';
    const counterHex = hex.slice(8) || '0';
    return new ZXID(parseInt(epochHex, 16), parseInt(counterHex, 16));
  }
}

const ZabState = {
  ELECTION: 'ELECTION',
  DISCOVERY: 'DISCOVERY',
  SYNCHRONIZATION: 'SYNCHRONIZATION',
  BROADCAST: 'BROADCAST'
};

const ZabRole = {
  LEADER: 'LEADER',
  FOLLOWER: 'FOLLOWER',
  OBSERVER: 'OBSERVER'
};

class ZabProposal {
  constructor(zxid, command) {
    this.zxid = zxid;
    this.command = command;
    this.timestamp = Date.now();
    this.acks = new Set();
    this.committed = false;
  }
}

class ZabNode extends EventEmitter {
  constructor(nodeId, peers = [], options = {}) {
    super();
    this.nodeId = nodeId;
    this.peers = peers.filter(p => p !== nodeId);
    this.logger = getLogger(`zab:${nodeId}`);

    this.quorumSize = Math.floor((this.peers.length + 1) / 2) + 1;
    this.state = ZabState.ELECTION;
    this.role = ZabRole.FOLLOWER;

    this.currentEpoch = 0;
    this.counter = 0;
    this.lastZxid = new ZXID(0, 0);

    // Transaction History Log: Map(zxidString -> ZabProposal)
    this.history = new Map();
    this.committedLog = [];
    this.stateMachine = new Map(); // key -> value

    // Leader state
    this.leaderId = null;
    this.epochFollowerAcks = new Set();

    // Transport RPC
    this.sendRpc = options.sendRpc || (async () => { throw new Error('sendRpc transport not configured'); });
  }

  _nextZxid() {
    this.counter++;
    const next = new ZXID(this.currentEpoch, this.counter);
    this.lastZxid = next;
    return next;
  }

  /**
   * Fast Leader Election (FLE)
   */
  async startElection() {
    this.state = ZabState.ELECTION;
    this.role = ZabRole.FOLLOWER;
    this.leaderId = null;
    this.logger.info(`Starting ZAB leader election with lastZxid: ${this.lastZxid.toString()}`);

    const votes = new Map();
    votes.set(this.nodeId, {
      candidateId: this.nodeId,
      lastZxid: this.lastZxid.toString(),
      epoch: this.currentEpoch
    });

    const electionPromises = this.peers.map(async (peerId) => {
      try {
        const response = await this.sendRpc(peerId, 'ZAB_VOTE_REQUEST', {
          candidateId: this.nodeId,
          lastZxid: this.lastZxid.toString(),
          epoch: this.currentEpoch
        });

        if (response && response.vote) {
          votes.set(peerId, response.vote);
        }
      } catch (err) {
        this.logger.debug(`Vote request failed for peer ${peerId}: ${err.message}`);
      }
    });

    await Promise.all(electionPromises);

    // Tally votes
    const voteCounts = {};
    for (const v of votes.values()) {
      voteCounts[v.candidateId] = (voteCounts[v.candidateId] || 0) + 1;
    }

    let winner = null;
    for (const [candidate, count] of Object.entries(voteCounts)) {
      if (count >= this.quorumSize) {
        winner = candidate;
        break;
      }
    }

    if (winner === this.nodeId) {
      await this._becomeLeader();
    } else if (winner) {
      this.leaderId = winner;
      this.role = ZabRole.FOLLOWER;
      this.state = ZabState.DISCOVERY;
      this.logger.info(`Elected leader: ${winner}`);
    } else {
      this.logger.warn('Election failed to reach quorum, retrying...');
    }
  }

  async _becomeLeader() {
    this.role = ZabRole.LEADER;
    this.leaderId = this.nodeId;
    this.currentEpoch++;
    this.counter = 0;
    this.state = ZabState.DISCOVERY;
    this.logger.info(`Became ZAB Leader for new Epoch ${this.currentEpoch}`);

    // Discovery phase: Establish new epoch with followers
    this.epochFollowerAcks = new Set([this.nodeId]);
    const epochPromises = this.peers.map(async (peerId) => {
      try {
        const res = await this.sendRpc(peerId, 'ZAB_NEW_EPOCH', {
          epoch: this.currentEpoch,
          leaderId: this.nodeId
        });
        if (res && res.accepted) {
          this.epochFollowerAcks.add(peerId);
        }
      } catch (e) {
        this.logger.debug(`New epoch RPC failed for ${peerId}`);
      }
    });

    await Promise.all(epochPromises);

    if (this.epochFollowerAcks.size >= this.quorumSize) {
      this.state = ZabState.BROADCAST;
      this.logger.info(`Leader transitioned to BROADCAST state for Epoch ${this.currentEpoch}`);
      this.emit('leader_active', { epoch: this.currentEpoch });
    }
  }

  handleVoteRequestRPC(payload) {
    const { candidateId, lastZxid: lastZxidStr, epoch } = payload;
    const reqZxid = ZXID.fromString(lastZxidStr);

    let voteForCandidate = false;
    if (epoch > this.currentEpoch) {
      voteForCandidate = true;
    } else if (epoch === this.currentEpoch) {
      if (reqZxid.isGreaterThan(this.lastZxid) || reqZxid.isEquals(this.lastZxid)) {
        voteForCandidate = true;
      }
    }

    const chosenCandidate = voteForCandidate ? candidateId : this.nodeId;
    return {
      vote: {
        candidateId: chosenCandidate,
        lastZxid: this.lastZxid.toString(),
        epoch: this.currentEpoch
      }
    };
  }

  handleNewEpochRPC(payload) {
    const { epoch, leaderId } = payload;
    if (epoch > this.currentEpoch) {
      this.currentEpoch = epoch;
      this.leaderId = leaderId;
      this.role = ZabRole.FOLLOWER;
      this.state = ZabState.BROADCAST;
      return { accepted: true, lastZxid: this.lastZxid.toString(), from: this.nodeId };
    }
    return { accepted: false, currentEpoch: this.currentEpoch, from: this.nodeId };
  }

  /**
   * Phase 1 of Atomic Broadcast: Propose a command
   */
  async propose(command) {
    if (this.role !== ZabRole.LEADER || this.state !== ZabState.BROADCAST) {
      throw new Error(`Cannot propose command: node is not an active leader (role=${this.role}, state=${this.state})`);
    }

    const zxid = this._nextZxid();
    const proposal = new ZabProposal(zxid, command);
    proposal.acks.add(this.nodeId);
    this.history.set(zxid.toString(), proposal);

    this.logger.info(`Leader broadcasting proposal ${zxid.toString()}`);

    const ackPromises = this.peers.map(async (peerId) => {
      try {
        const response = await this.sendRpc(peerId, 'ZAB_PROPOSE', {
          zxid: zxid.toString(),
          command,
          leaderId: this.nodeId
        });

        if (response && response.acked) {
          proposal.acks.add(peerId);
        }
      } catch (err) {
        this.logger.debug(`Proposal ACK failed from ${peerId}: ${err.message}`);
      }
    });

    await Promise.all(ackPromises);

    if (proposal.acks.size >= this.quorumSize) {
      await this.commit(zxid);
      return { success: true, zxid: zxid.toString(), command };
    }

    throw new Error(`Quorum ACK not reached for proposal ${zxid.toString()}`);
  }

  handleProposeRPC(payload) {
    const { zxid: zxidStr, command, leaderId } = payload;
    const zxid = ZXID.fromString(zxidStr);

    if (this.leaderId && this.leaderId !== leaderId) {
      return { acked: false, reason: 'Invalid leader' };
    }

    const proposal = new ZabProposal(zxid, command);
    this.history.set(zxidStr, proposal);
    this.lastZxid = zxid;

    return { acked: true, zxid: zxidStr, from: this.nodeId };
  }

  /**
   * Phase 2 of Atomic Broadcast: Commit proposal
   */
  async commit(zxid) {
    const zxidStr = typeof zxid === 'string' ? zxid : zxid.toString();
    const proposal = this.history.get(zxidStr);
    if (!proposal) return;

    proposal.committed = true;
    this.committedLog.push(proposal);
    this._applyCommand(proposal.command);

    this.logger.info(`Committed proposal ${zxidStr} to state machine`);

    // Broadcast commit to followers
    this.peers.forEach(peerId => {
      this.sendRpc(peerId, 'ZAB_COMMIT', {
        zxid: zxidStr,
        leaderId: this.nodeId
      }).catch(() => {});
    });
  }

  handleCommitRPC(payload) {
    const { zxid: zxidStr } = payload;
    const proposal = this.history.get(zxidStr);
    if (proposal) {
      proposal.committed = true;
      this.committedLog.push(proposal);
      this._applyCommand(proposal.command);
      return { committed: true, zxid: zxidStr, from: this.nodeId };
    }
    return { committed: false, reason: 'Proposal not found in follower history' };
  }

  _applyCommand(command) {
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
      role: this.role,
      state: this.state,
      currentEpoch: this.currentEpoch,
      lastZxid: this.lastZxid.toString(),
      committedCount: this.committedLog.length,
      stateMachine: Object.fromEntries(this.stateMachine),
      leaderId: this.leaderId
    };
  }
}

module.exports = {
  ZXID,
  ZabState,
  ZabRole,
  ZabProposal,
  ZabNode
};
