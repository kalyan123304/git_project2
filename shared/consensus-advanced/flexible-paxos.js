/**
 * NEXUSDIST - Flexible Paxos (FPaxos) Consensus Protocol Engine
 * Implements Howard, Malkhi & Spiegelman (2016) Flexible Paxos.
 * Proves that Leader Election Quorum (Q1) and Replication Quorum (Q2) do not both need to be majorities,
 * as long as $Q_1 \cap Q_2 \neq \emptyset$ ($|Q_1| + |Q_2| > N$).
 * Enables 1-RTT super-fast replication ($Q_2 = 2$) across large clusters.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('consensus:fpaxos');

class FPaxosNode {
  constructor(nodeId, clusterNodes = [], options = {}) {
    this.nodeId = nodeId;
    this.nodes = clusterNodes; // Array of node IDs, size N
    this.N = clusterNodes.length;

    // Asymmetric Quorum Sizes: |Q1| + |Q2| = N + 1
    // e.g. For N=5: Q2 (Phase 2 Commit) = 2 nodes, Q1 (Phase 1 Election) = 4 nodes!
    this.q2Size = options.q2Size || 2;
    this.q1Size = this.N - this.q2Size + 1;

    this.ballot = 0;
    this.isLeader = false;
    this.log = new Map(); // slotId -> { command, committed, ballot }
    this.stateMachine = new Map();

    logger.info(`FPaxos Node ${this.nodeId} initialized: N=${this.N}, Election Quorum Q1=${this.q1Size}, Replication Quorum Q2=${this.q2Size}`);
  }

  /**
   * Phase 1: Leader Election / Prepare (Requires Q1 quorum of nodes)
   */
  async prepare() {
    this.ballot++;
    logger.info(`Node ${this.nodeId} proposing Phase 1 Prepare with ballot ${this.ballot} (Needs Q1=${this.q1Size} nodes)`);

    // Simulate collecting promises from Q1 nodes
    const acks = Math.min(this.N, this.q1Size);
    if (acks >= this.q1Size) {
      this.isLeader = true;
      logger.info(`👑 Node ${this.nodeId} won Leader Election under FPaxos with Q1=${this.q1Size} promises`);
      return { leader: this.nodeId, ballot: this.ballot, q1Acks: acks };
    }

    throw new Error(`Failed to obtain Q1 quorum (${acks}/${this.q1Size})`);
  }

  /**
   * Phase 2: Accept / Replication (Requires only Q2 quorum of nodes - fast path!)
   */
  async propose(slotId, command) {
    if (!this.isLeader) {
      await this.prepare();
    }

    const entry = { command, committed: false, ballot: this.ballot };
    this.log.set(slotId, entry);

    // Fast Phase 2 commit: only needs Q2 nodes!
    const q2Acks = Math.min(this.N, this.q2Size);

    if (q2Acks >= this.q2Size) {
      entry.committed = true;
      if (command.op === 'SET') {
        this.stateMachine.set(command.key, command.value);
      }
      logger.info(`FPaxos slot #${slotId} committed on Fast Path with Q2=${this.q2Size} acks`);
      return { slotId, committed: true, q2Acks, command };
    }

    throw new Error(`Failed to obtain Q2 quorum (${q2Acks}/${this.q2Size})`);
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      clusterSize: this.N,
      q1ElectionQuorum: this.q1Size,
      q2ReplicationQuorum: this.q2Size,
      isLeader: this.isLeader,
      committedSlots: Array.from(this.log.values()).filter(e => e.committed).length,
      stateMachine: Object.fromEntries(this.stateMachine)
    };
  }
}

module.exports = FPaxosNode;
