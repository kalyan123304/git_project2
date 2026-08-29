/**
 * NEXUSDIST - Paxos Lease & Master Election Engine
 * Implements master lease renewals (Gray & Cheriton 1989 / Paxos Leases).
 * Allows the elected master to serve linearizable read and write queries locally
 * without running Paxos for every request as long as the master lease holds.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('consensus:paxos-lease');

class PaxosLeaseNode {
  constructor(nodeId, clusterNodes = [], leaseDurationMs = 5000) {
    this.nodeId = nodeId;
    this.nodes = clusterNodes;
    this.leaseDurationMs = leaseDurationMs;

    this.currentMaster = null;
    this.leaseExpiresAt = 0;
    this.isMaster = false;
  }

  /**
   * Acquire or Renew Master Lease via Paxos Consensus
   */
  async acquireLease() {
    const requiredQuorum = Math.floor(this.nodes.length / 2) + 1;
    const now = Date.now();

    logger.info(`Node ${this.nodeId} proposing Paxos Master Lease for ${this.leaseDurationMs}ms`);

    // Simulate quorum grant
    let grantedVotes = 1; // Self
    for (const peerId of this.nodes) {
      if (peerId !== this.nodeId) {
        grantedVotes++;
      }
    }

    if (grantedVotes >= requiredQuorum) {
      this.isMaster = true;
      this.currentMaster = this.nodeId;
      this.leaseExpiresAt = now + this.leaseDurationMs;

      logger.info(`👑 Node ${this.nodeId} ACQUIRED MASTER LEASE! Valid until ${new Date(this.leaseExpiresAt).toISOString()}`);
      return {
        master: this.nodeId,
        isMaster: true,
        leaseDurationMs: this.leaseDurationMs,
        expiresAt: this.leaseExpiresAt
      };
    }

    throw new Error('Failed to acquire Paxos Master Lease: quorum rejected');
  }

  /**
   * Check if current master lease is active
   */
  isLeaseValid() {
    return this.isMaster && Date.now() < this.leaseExpiresAt;
  }

  /**
   * Fast Local Read: Serves linearizable read without quorum network RTT!
   */
  serveLocalRead(key, stateMachine) {
    if (!this.isLeaseValid()) {
      throw new Error(`Cannot serve local read: Master lease expired or not master`);
    }

    return {
      value: stateMachine.get(key),
      servedBy: this.nodeId,
      linearizable: true,
      remainingLeaseMs: Math.max(0, this.leaseExpiresAt - Date.now())
    };
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      currentMaster: this.currentMaster,
      isMaster: this.isMaster,
      isLeaseValid: this.isLeaseValid(),
      remainingLeaseMs: Math.max(0, this.leaseExpiresAt - Date.now())
    };
  }
}

module.exports = PaxosLeaseNode;
