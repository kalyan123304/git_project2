/**
 * NEXUSDIST Raft Consensus - Individual Node Implementation
 * Implements Leader Election, Log Replication, Heartbeat Pinging, and Quorum Voting
 */

const RaftLog = require('./raft-log');
const ElectionTimer = require('./election-timer');
const { getLogger } = require('../utils/logger');

const NodeRole = Object.freeze({
  FOLLOWER: 'FOLLOWER',
  CANDIDATE: 'CANDIDATE',
  LEADER: 'LEADER'
});

class RaftNode {
  constructor(nodeId, cluster) {
    this.nodeId = nodeId;
    this.cluster = cluster;
    this.logger = getLogger(`raft:${nodeId}`);

    // Persistent state on all servers
    this.currentTerm = 0;
    this.votedFor = null;
    this.log = new RaftLog();

    // Volatile state on all servers
    this.role = NodeRole.FOLLOWER;
    this.leaderId = null;
    this.isIsolated = false; // Network partition simulation flag

    // Volatile state on leaders
    this.nextIndex = new Map();  // peerId -> next log index to send
    this.matchIndex = new Map(); // peerId -> highest known replicated log index

    // Timers
    this.electionTimer = new ElectionTimer(() => this._startElection(), 300, 600);
    this.heartbeatTimer = null;
    this.heartbeatIntervalMs = 100;

    this.stateMachine = []; // Applied commands
  }

  start() {
    this.role = NodeRole.FOLLOWER;
    this.electionTimer.start();
    this.logger.info(`Node ${this.nodeId} started as FOLLOWER (Term: ${this.currentTerm})`);
  }

  stop() {
    this.electionTimer.stop();
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  _startElection() {
    if (this.isIsolated) return;

    this.role = NodeRole.CANDIDATE;
    this.currentTerm++;
    this.votedFor = this.nodeId;
    this.electionTimer.reset();
    this.logger.info(`Node ${this.nodeId} started election for Term ${this.currentTerm}`);

    const peers = this.cluster.getPeers(this.nodeId);
    let votesReceived = 1; // Vote for self
    const majority = Math.floor((peers.length + 1) / 2) + 1;

    for (const peer of peers) {
      if (this.isIsolated || peer.isIsolated) continue;

      const requestVoteArgs = {
        term: this.currentTerm,
        candidateId: this.nodeId,
        lastLogIndex: this.log.getLastIndex(),
        lastLogTerm: this.log.getLastTerm()
      };

      setImmediate(() => {
        const reply = peer.handleRequestVote(requestVoteArgs);
        if (reply.term > this.currentTerm) {
          this._becomeFollower(reply.term);
          return;
        }

        if (this.role === NodeRole.CANDIDATE && reply.voteGranted && reply.term === this.currentTerm) {
          votesReceived++;
          if (votesReceived >= majority) {
            this._becomeLeader();
          }
        }
      });
    }
  }

  _becomeLeader() {
    this.role = NodeRole.LEADER;
    this.leaderId = this.nodeId;
    this.electionTimer.stop();
    this.logger.info(`Node ${this.nodeId} became LEADER for Term ${this.currentTerm}`);

    const peers = this.cluster.getPeers(this.nodeId);
    for (const peer of peers) {
      this.nextIndex.set(peer.nodeId, this.log.getLastIndex() + 1);
      this.matchIndex.set(peer.nodeId, 0);
    }

    this._sendHeartbeats();
    this.heartbeatTimer = setInterval(() => this._sendHeartbeats(), this.heartbeatIntervalMs);
    if (this.heartbeatTimer.unref) this.heartbeatTimer.unref();
  }

  _becomeFollower(term, leaderId = null) {
    this.role = NodeRole.FOLLOWER;
    this.currentTerm = term;
    this.votedFor = null;
    this.leaderId = leaderId;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.electionTimer.reset();
  }

  _sendHeartbeats() {
    if (this.role !== NodeRole.LEADER || this.isIsolated) return;

    const peers = this.cluster.getPeers(this.nodeId);
    for (const peer of peers) {
      if (this.isIsolated || peer.isIsolated) continue;

      const prevLogIndex = (this.nextIndex.get(peer.nodeId) || 1) - 1;
      const prevLog = this.log.getEntry(prevLogIndex) || { term: 0 };
      const entriesToSend = this.log.getEntriesFrom(prevLogIndex + 1);

      const appendArgs = {
        term: this.currentTerm,
        leaderId: this.nodeId,
        prevLogIndex,
        prevLogTerm: prevLog.term,
        entries: entriesToSend,
        leaderCommit: this.log.commitIndex
      };

      setImmediate(() => {
        const reply = peer.handleAppendEntries(appendArgs);
        if (reply.term > this.currentTerm) {
          this._becomeFollower(reply.term);
          return;
        }

        if (this.role === NodeRole.LEADER) {
          if (reply.success) {
            this.nextIndex.set(peer.nodeId, prevLogIndex + entriesToSend.length + 1);
            this.matchIndex.set(peer.nodeId, prevLogIndex + entriesToSend.length);
            this._checkAndAdvanceCommitIndex();
          } else {
            // Decrement nextIndex and retry on next heartbeat
            const currentNext = this.nextIndex.get(peer.nodeId) || 1;
            this.nextIndex.set(peer.nodeId, Math.max(1, currentNext - 1));
          }
        }
      });
    }
  }

  _checkAndAdvanceCommitIndex() {
    const peers = this.cluster.getPeers(this.nodeId);
    const totalNodes = peers.length + 1;
    const majority = Math.floor(totalNodes / 2) + 1;

    for (let N = this.log.commitIndex + 1; N <= this.log.getLastIndex(); N++) {
      if (this.log.getEntry(N).term === this.currentTerm) {
        let matchCount = 1; // self
        for (const peer of peers) {
          if ((this.matchIndex.get(peer.nodeId) || 0) >= N) {
            matchCount++;
          }
        }

        if (matchCount >= majority) {
          this.log.commitIndex = N;
          this._applyCommittedEntries();
        }
      }
    }
  }

  _applyCommittedEntries() {
    while (this.log.commitIndex > this.log.lastApplied) {
      this.log.lastApplied++;
      const entry = this.log.getEntry(this.log.lastApplied);
      if (entry && entry.command) {
        this.stateMachine.push(entry.command);
        this.logger.debug(`Node ${this.nodeId} applied entry ${entry.index}: ${JSON.stringify(entry.command)}`);
      }
    }
  }

  handleRequestVote(args) {
    if (this.isIsolated) return { term: this.currentTerm, voteGranted: false };

    if (args.term > this.currentTerm) {
      this._becomeFollower(args.term);
    }

    let voteGranted = false;
    if (
      args.term === this.currentTerm &&
      (this.votedFor === null || this.votedFor === args.candidateId)
    ) {
      // Check candidate's log is at least as up-to-date as receiver's log
      const lastTerm = this.log.getLastTerm();
      const lastIndex = this.log.getLastIndex();

      const isUpToDate =
        args.lastLogTerm > lastTerm ||
        (args.lastLogTerm === lastTerm && args.lastLogIndex >= lastIndex);

      if (isUpToDate) {
        voteGranted = true;
        this.votedFor = args.candidateId;
        this.electionTimer.reset();
      }
    }

    return { term: this.currentTerm, voteGranted };
  }

  handleAppendEntries(args) {
    if (this.isIsolated) return { term: this.currentTerm, success: false };

    if (args.term > this.currentTerm) {
      this._becomeFollower(args.term, args.leaderId);
    }

    if (args.term < this.currentTerm) {
      return { term: this.currentTerm, success: false };
    }

    // Reset election timer upon valid heartbeat
    this.electionTimer.reset();
    this.leaderId = args.leaderId;

    // Check log matching property
    const prevEntry = this.log.getEntry(args.prevLogIndex);
    if (args.prevLogIndex > 0 && (!prevEntry || prevEntry.term !== args.prevLogTerm)) {
      return { term: this.currentTerm, success: false };
    }

    // Insert new entries
    if (args.entries && args.entries.length > 0) {
      for (let i = 0; i < args.entries.length; i++) {
        const entry = args.entries[i];
        const existing = this.log.getEntry(entry.index);
        if (existing && existing.term !== entry.term) {
          this.log.truncateFrom(entry.index);
        }
        if (!this.log.getEntry(entry.index)) {
          this.log.append(entry.term, entry.command);
        }
      }
    }

    // Update commit index
    if (args.leaderCommit > this.log.commitIndex) {
      this.log.commitIndex = Math.min(args.leaderCommit, this.log.getLastIndex());
      this._applyCommittedEntries();
    }

    return { term: this.currentTerm, success: true };
  }

  /**
   * Submit client command to cluster
   */
  async submitCommand(command) {
    if (this.role !== NodeRole.LEADER) {
      throw new Error(`Cannot submit command to non-leader. Current leader: ${this.leaderId || 'None'}`);
    }

    const entry = this.log.append(this.currentTerm, command);
    this._sendHeartbeats();
    return entry;
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      role: this.role,
      currentTerm: this.currentTerm,
      votedFor: this.votedFor,
      leaderId: this.leaderId,
      isIsolated: this.isIsolated,
      log: this.log.toJSON(),
      stateMachineLength: this.stateMachine.length
    };
  }
}

module.exports = {
  RaftNode,
  NodeRole
};
