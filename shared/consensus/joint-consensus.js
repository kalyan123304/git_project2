/**
 * NEXUSDIST - Raft Joint Consensus Dynamic Cluster Reconfiguration
 * Implements Ongaro & Ousterhout Joint Consensus ($C_{old,new}$) configuration transitions.
 * Allows safe online addition and removal of nodes without cluster downtime or dual-leader risks.
 */

'use strict';

const { getLogger } = require('../utils/logger');

class ClusterConfiguration {
  constructor(nodes = [], oldNodes = null) {
    this.nodes = new Set(nodes);
    this.oldNodes = oldNodes ? new Set(oldNodes) : null; // Non-null during Joint Consensus (C_old,new)
    this.isJoint = Boolean(oldNodes && oldNodes.length > 0);
  }

  hasQuorum(voters) {
    const voterSet = new Set(voters);

    // Standard single configuration quorum
    if (!this.isJoint) {
      const needed = Math.floor(this.nodes.size / 2) + 1;
      let count = 0;
      for (const node of this.nodes) {
        if (voterSet.has(node)) count++;
      }
      return count >= needed;
    }

    // Joint Consensus: Requires majorities of BOTH C_old and C_new independently
    const neededOld = Math.floor(this.oldNodes.size / 2) + 1;
    const neededNew = Math.floor(this.nodes.size / 2) + 1;

    let countOld = 0;
    for (const node of this.oldNodes) {
      if (voterSet.has(node)) countOld++;
    }

    let countNew = 0;
    for (const node of this.nodes) {
      if (voterSet.has(node)) countNew++;
    }

    return (countOld >= neededOld) && (countNew >= neededNew);
  }

  toJSON() {
    return {
      isJoint: this.isJoint,
      nodes: Array.from(this.nodes),
      oldNodes: this.oldNodes ? Array.from(this.oldNodes) : null
    };
  }
}

class JointConsensusCoordinator {
  constructor(clusterId, initialNodes = []) {
    this.clusterId = clusterId;
    this.logger = getLogger(`raft:reconfig:${clusterId}`);
    this.currentConfig = new ClusterConfiguration(initialNodes);
    this.pendingNewConfig = null;
    this.stage = 'STABLE'; // 'STABLE' -> 'JOINT_COMMITTING' -> 'FINAL_COMMITTING'
  }

  /**
   * Step 1: Propose transition to Joint Configuration (C_old,new)
   */
  startReconfiguration(newNodesList) {
    if (this.stage !== 'STABLE') {
      throw new Error(`Cannot start reconfiguration: cluster in transitional stage ${this.stage}`);
    }

    const oldNodes = Array.from(this.currentConfig.nodes);
    this.currentConfig = new ClusterConfiguration(newNodesList, oldNodes);
    this.pendingNewConfig = newNodesList;
    this.stage = 'JOINT_COMMITTING';

    this.logger.info(`Entered Joint Consensus stage: C_old=[${oldNodes.join(',')}] -> C_new=[${newNodesList.join(',')}]`);
    return this.currentConfig;
  }

  /**
   * Step 2: Once C_old,new is committed to majority of both configurations, transition to C_new
   */
  commitJointConfiguration() {
    if (this.stage !== 'JOINT_COMMITTING') {
      throw new Error(`Invalid stage for joint commit: ${this.stage}`);
    }

    this.currentConfig = new ClusterConfiguration(this.pendingNewConfig);
    this.pendingNewConfig = null;
    this.stage = 'STABLE';

    this.logger.info(`Reconfiguration complete. Cluster now running stable on C_new=[${Array.from(this.currentConfig.nodes).join(',')}]`);
    return this.currentConfig;
  }

  abortReconfiguration() {
    if (this.currentConfig.oldNodes) {
      this.currentConfig = new ClusterConfiguration(Array.from(this.currentConfig.oldNodes));
    }
    this.pendingNewConfig = null;
    this.stage = 'STABLE';
    this.logger.warn('Cluster reconfiguration aborted. Rolled back to C_old.');
  }
}

module.exports = {
  ClusterConfiguration,
  JointConsensusCoordinator
};
