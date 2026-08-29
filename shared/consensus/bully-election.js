/**
 * NEXUSDIST - Bully Leader Election Algorithm (Garcia-Molina)
 * Classical distributed leader election algorithm for synchronous networks.
 * Nodes with highest numeric IDs bully lower-ID nodes to assert leadership
 * using ELECTION, ANSWER, and COORDINATOR messages.
 */

'use strict';

const { getLogger } = require('../utils/logger');

class BullyElectionNode {
  constructor(numericId, clusterMembers = [], options = {}) {
    this.id = numericId; // Higher numeric ID has higher priority
    this.cluster = clusterMembers; // Array of numeric IDs
    this.logger = getLogger(`bully:${this.id}`);

    this.leaderId = null;
    this.isLeader = false;
    this.electionInProgress = false;
    this.timeoutMs = options.timeoutMs || 2000;

    this.sendRpc = options.sendRpc || null;
  }

  /**
   * Start election when current leader is suspected dead
   */
  async startElection() {
    this.electionInProgress = true;
    this.logger.info(`Node ${this.id} initiated Bully Leader Election`);

    // Find all nodes with higher ID
    const higherNodes = this.cluster.filter(nid => nid > this.id);

    if (higherNodes.length === 0) {
      // Highest ID in cluster: Declare self coordinator immediately
      await this._declareCoordinator();
      return;
    }

    let receivedAnswer = false;
    const electionPromises = higherNodes.map(async (higherId) => {
      try {
        if (this.sendRpc) {
          const res = await this.sendRpc(higherId, 'BULLY_ELECTION', { from: this.id });
          if (res && res.answer) {
            receivedAnswer = true;
          }
        }
      } catch (e) {}
    });

    await Promise.all(electionPromises);

    if (receivedAnswer) {
      this.logger.debug(`Node ${this.id} received ANSWER from higher node; waiting for COORDINATOR message`);
      // Wait for coordinator announcement
      setTimeout(() => {
        if (this.electionInProgress && !this.isLeader) {
          this.logger.warn(`No coordinator announcement received within timeout; restarting election`);
          this.startElection();
        }
      }, this.timeoutMs);
    } else {
      // No higher node responded: Declare self coordinator
      await this._declareCoordinator();
    }
  }

  async _declareCoordinator() {
    this.isLeader = true;
    this.leaderId = this.id;
    this.electionInProgress = false;
    this.logger.info(`👑 Node ${this.id} ELECTED AS LEADER / COORDINATOR`);

    // Broadcast COORDINATOR to all other nodes
    this.cluster.forEach(nid => {
      if (nid !== this.id && this.sendRpc) {
        this.sendRpc(nid, 'BULLY_COORDINATOR', { leaderId: this.id }).catch(() => {});
      }
    });
  }

  handleElectionMessage(fromId) {
    this.logger.info(`Node ${this.id} received ELECTION from lower node ${fromId}; sending ANSWER and bullying`);
    // Immediately start own election to bully lower node
    setImmediate(() => this.startElection());
    return { answer: true, from: this.id };
  }

  handleCoordinatorMessage(leaderId) {
    this.leaderId = leaderId;
    this.isLeader = (leaderId === this.id);
    this.electionInProgress = false;
    this.logger.info(`Node ${this.id} acknowledged new leader: ${leaderId}`);
    return { ack: true };
  }

  getSnapshot() {
    return {
      id: this.id,
      leaderId: this.leaderId,
      isLeader: this.isLeader,
      electionInProgress: this.electionInProgress
    };
  }
}

module.exports = BullyElectionNode;
