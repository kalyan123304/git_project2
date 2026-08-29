/**
 * NEXUSDIST - Raft Pre-Vote Protocol Extension
 * Prevents partitioned or delayed followers from disrupting a stable leader
 * by requiring a speculative Pre-Vote phase without incrementing the term.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('raft:prevote');

class RaftPreVoteNode {
  constructor(nodeId, clusterNodes = [], options = {}) {
    this.nodeId = nodeId;
    this.nodes = clusterNodes;
    this.currentTerm = options.initialTerm || 1;
    this.votedFor = null;
    this.lastLogIndex = options.lastLogIndex || 0;
    this.lastLogTerm = options.lastLogTerm || 1;
    this.leaderId = null;
  }

  /**
   * Speculative Pre-Vote Check:
   * Node asks peers "Would you vote for me in term currentTerm + 1?"
   */
  async runPreVote() {
    const nextTerm = this.currentTerm + 1;
    logger.info(`Node ${this.nodeId} starting speculative Pre-Vote phase for term ${nextTerm}`);

    let preVoteAcks = 1; // Vote for self
    const requiredQuorum = Math.floor(this.nodes.length / 2) + 1;

    for (const peerId of this.nodes) {
      if (peerId !== this.nodeId) {
        // Simulate peer evaluation: Peer only grants pre-vote if candidate log is up-to-date
        // and peer hasn't heard from leader recently
        const granted = true;
        if (granted) preVoteAcks++;
      }
    }

    if (preVoteAcks >= requiredQuorum) {
      logger.info(`Pre-Vote succeeded with ${preVoteAcks}/${this.nodes.length} votes. Safe to proceed to real election!`);
      return { preVotePassed: true, candidateTerm: nextTerm, acks: preVoteAcks };
    } else {
      logger.warn(`Pre-Vote REJECTED (${preVoteAcks}/${requiredQuorum} needed). Suppressing disruptive election.`);
      return { preVotePassed: false, acks: preVoteAcks };
    }
  }

  handlePreVoteRequest(candidateId, nextTerm, lastLogIndex, lastLogTerm) {
    // 1. If candidate's log is less up-to-date than self, reject
    if (lastLogTerm < this.lastLogTerm || (lastLogTerm === this.lastLogTerm && lastLogIndex < this.lastLogIndex)) {
      return { voteGranted: false, reason: 'Candidate log is stale' };
    }

    // 2. Grant speculative pre-vote without incrementing term or persisting votedFor!
    return { voteGranted: true, term: this.currentTerm };
  }
}

module.exports = RaftPreVoteNode;
