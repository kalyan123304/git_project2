/**
 * NEXUSDIST Raft Consensus - Multi-Node Cluster Simulator
 * Simulates network partitions, leader elections, split-brain avoidance, and log replication
 */

const { RaftNode, NodeRole } = require('./raft-node');
const { getLogger } = require('../utils/logger');

class RaftCluster {
  constructor(nodeCount = 3) {
    this.logger = getLogger('raft-cluster');
    this.nodes = new Map();

    for (let i = 1; i <= nodeCount; i++) {
      const nodeId = `raft_node_${i}`;
      this.nodes.set(nodeId, new RaftNode(nodeId, this));
    }
  }

  start() {
    this.logger.info(`Starting Raft Cluster with ${this.nodes.size} nodes`);
    for (const node of this.nodes.values()) {
      node.start();
    }
  }

  stop() {
    this.logger.info('Stopping Raft Cluster');
    for (const node of this.nodes.values()) {
      node.stop();
    }
  }

  getPeers(nodeId) {
    const peers = [];
    for (const [id, node] of this.nodes.entries()) {
      if (id !== nodeId) {
        peers.push(node);
      }
    }
    return peers;
  }

  getLeader() {
    for (const node of this.nodes.values()) {
      if (node.role === NodeRole.LEADER && !node.isIsolated) {
        return node;
      }
    }
    return null;
  }

  isolateNode(nodeId) {
    const node = this.nodes.get(nodeId);
    if (node) {
      node.isIsolated = true;
      this.logger.warn(`Simulating network isolation for Raft node: ${nodeId}`);
    }
  }

  reconnectNode(nodeId) {
    const node = this.nodes.get(nodeId);
    if (node) {
      node.isIsolated = false;
      this.logger.info(`Reconnected Raft node: ${nodeId}`);
      node.electionTimer.reset();
    }
  }

  async submitCommand(command) {
    const leader = this.getLeader();
    if (!leader) {
      throw new Error('No active Raft leader elected in cluster');
    }
    return await leader.submitCommand(command);
  }

  getClusterSnapshot() {
    const snapshot = {};
    for (const [id, node] of this.nodes.entries()) {
      snapshot[id] = node.getSnapshot();
    }
    return {
      nodeCount: this.nodes.size,
      leaderId: this.getLeader()?.nodeId || null,
      nodes: snapshot
    };
  }
}

const defaultRaftCluster = new RaftCluster(3);

module.exports = {
  RaftCluster,
  raftCluster: defaultRaftCluster
};
