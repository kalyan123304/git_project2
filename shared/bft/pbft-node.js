/**
 * NEXUSDIST - Practical Byzantine Fault Tolerance (PBFT) Consensus Engine
 * Castro & Liskov (1999) PBFT protocol tolerating up to f Byzantine (malicious/corrupted) nodes
 * in a system of N >= 3f + 1 nodes.
 * Features Pre-Prepare, Prepare (2f+1 quorum), and Commit (2f+1 quorum) state transitions.
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../utils/logger');

class PBFTDigest {
  static hash(message) {
    return crypto.createHash('sha256').update(JSON.stringify(message)).digest('hex');
  }
}

class PBFTMessage {
  constructor(type, view, sequenceNumber, digest, nodeId, signature = null) {
    this.type = type; // 'PRE_PREPARE', 'PREPARE', 'COMMIT'
    this.view = view;
    this.sequenceNumber = sequenceNumber;
    this.digest = digest;
    this.nodeId = nodeId;
    this.signature = signature || `sig_${nodeId}_${Date.now()}`;
  }
}

class PBFTNode {
  constructor(nodeId, clusterNodes = [], options = {}) {
    this.nodeId = nodeId;
    this.nodes = clusterNodes; // Array of node IDs
    this.logger = getLogger(`pbft:${nodeId}`);

    this.f = Math.floor((this.nodes.length - 1) / 3); // Max tolerated Byzantine faults
    this.quorumSize = (2 * this.f) + 1;

    this.view = 0;
    this.sequenceNumber = 0;

    // PBFT Message Logs: Map(seq -> { prePrepare, prepares: Map(nodeId -> msg), commits: Map(nodeId -> msg), state })
    this.log = new Map();
    this.stateMachine = new Map();

    this.sendRpc = options.sendRpc || null;
  }

  get isPrimary() {
    const primaryIdx = this.view % this.nodes.length;
    return this.nodes[primaryIdx] === this.nodeId;
  }

  get primaryId() {
    const primaryIdx = this.view % this.nodes.length;
    return this.nodes[primaryIdx];
  }

  /**
   * Primary: Step 1 - Broadcast PRE_PREPARE to all backup replicas
   */
  async propose(requestPayload) {
    if (!this.isPrimary) {
      throw new Error(`Node ${this.nodeId} is not primary in view ${this.view}`);
    }

    this.sequenceNumber++;
    const seq = this.sequenceNumber;
    const digest = PBFTDigest.hash(requestPayload);

    const prePrepareMsg = new PBFTMessage('PRE_PREPARE', this.view, seq, digest, this.nodeId);
    this._getLogEntry(seq).prePrepare = { msg: prePrepareMsg, request: requestPayload };
    this._getLogEntry(seq).prepares.set(this.nodeId, new PBFTMessage('PREPARE', this.view, seq, digest, this.nodeId));

    this.logger.info(`Primary proposed request #${seq} in view ${this.view} (digest=${digest.slice(0, 10)})`);

    // Broadcast Pre-Prepare to all replicas
    this.nodes.forEach(peerId => {
      if (peerId !== this.nodeId && this.sendRpc) {
        this.sendRpc(peerId, 'PBFT_PRE_PREPARE', {
          msg: prePrepareMsg,
          request: requestPayload
        }).catch(() => {});
      }
    });

    return { view: this.view, sequenceNumber: seq, digest };
  }

  /**
   * Replicas: Handle PRE_PREPARE and broadcast PREPARE
   */
  handlePrePrepareRPC(prePrepareMsg, request) {
    const { view, sequenceNumber: seq, digest, nodeId: senderId } = prePrepareMsg;

    if (view !== this.view || senderId !== this.primaryId) {
      return { accepted: false, reason: 'Invalid view or sender is not primary' };
    }

    const calculatedDigest = PBFTDigest.hash(request);
    if (calculatedDigest !== digest) {
      return { accepted: false, reason: 'Digest mismatch (Byzantine corruption detected)' };
    }

    const logEntry = this._getLogEntry(seq);
    logEntry.prePrepare = { msg: prePrepareMsg, request };

    // Broadcast PREPARE to all peers
    const prepareMsg = new PBFTMessage('PREPARE', this.view, seq, digest, this.nodeId);
    logEntry.prepares.set(this.nodeId, prepareMsg);

    this.nodes.forEach(peerId => {
      if (peerId !== this.nodeId && this.sendRpc) {
        this.sendRpc(peerId, 'PBFT_PREPARE', prepareMsg).catch(() => {});
      }
    });

    return { accepted: true, sequenceNumber: seq, from: this.nodeId };
  }

  /**
   * Step 2: Collect 2f + 1 PREPARE messages -> Transition to Prepared -> Broadcast COMMIT
   */
  handlePrepareRPC(prepareMsg) {
    const { view, sequenceNumber: seq, digest, nodeId: senderId } = prepareMsg;
    if (view !== this.view) return { accepted: false };

    const logEntry = this._getLogEntry(seq);
    logEntry.prepares.set(senderId, prepareMsg);

    // If reached 2f+1 prepare quorum and not yet committed
    if (logEntry.prepares.size >= this.quorumSize && logEntry.state === 'INITIAL') {
      logEntry.state = 'PREPARED';
      this.logger.debug(`Node ${this.nodeId} entered PREPARED state for seq #${seq} (${logEntry.prepares.size} prepares)`);

      // Broadcast COMMIT
      const commitMsg = new PBFTMessage('COMMIT', this.view, seq, digest, this.nodeId);
      logEntry.commits.set(this.nodeId, commitMsg);

      this.nodes.forEach(peerId => {
        if (peerId !== this.nodeId && this.sendRpc) {
          this.sendRpc(peerId, 'PBFT_COMMIT', commitMsg).catch(() => {});
        }
      });
    }

    return { received: true };
  }

  /**
   * Step 3: Collect 2f + 1 COMMIT messages -> Commit to State Machine
   */
  handleCommitRPC(commitMsg) {
    const { view, sequenceNumber: seq, nodeId: senderId } = commitMsg;
    if (view !== this.view) return { accepted: false };

    const logEntry = this._getLogEntry(seq);
    logEntry.commits.set(senderId, commitMsg);

    if (logEntry.commits.size >= this.quorumSize && logEntry.state !== 'COMMITTED') {
      logEntry.state = 'COMMITTED';
      if (logEntry.prePrepare && logEntry.prePrepare.request) {
        this._applyCommand(logEntry.prePrepare.request);
      }
      this.logger.info(`Node ${this.nodeId} COMMITTED request #${seq} to state machine (${logEntry.commits.size} commits)`);
    }

    return { received: true };
  }

  _getLogEntry(seq) {
    if (!this.log.has(seq)) {
      this.log.set(seq, {
        prePrepare: null,
        prepares: new Map(),
        commits: new Map(),
        state: 'INITIAL'
      });
    }
    return this.log.get(seq);
  }

  _applyCommand(cmd) {
    if (!cmd) return;
    if (cmd.op === 'SET') {
      this.stateMachine.set(cmd.key, cmd.value);
    } else if (cmd.op === 'DELETE') {
      this.stateMachine.delete(cmd.key);
    }
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      view: this.view,
      isPrimary: this.isPrimary,
      primaryId: this.primaryId,
      toleratedFaults: this.f,
      quorumSize: this.quorumSize,
      totalSequenceCommitted: Array.from(this.log.values()).filter(e => e.state === 'COMMITTED').length,
      stateMachine: Object.fromEntries(this.stateMachine)
    };
  }
}

module.exports = {
  PBFTDigest,
  PBFTMessage,
  PBFTNode
};
