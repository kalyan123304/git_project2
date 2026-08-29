/**
 * NEXUSDIST - Viewstamped Replication (VR Revisited) Protocol Engine
 * Implements the Oki & Liskov primary-backup state machine replication algorithm.
 * Features View Numbers, Op Numbers, Commit Numbers, Log Replication,
 * and View-Change Protocol with DoViewChange and StartView quorums.
 */

'use strict';

const { getLogger } = require('../utils/logger');

const VRStatus = {
  NORMAL: 'NORMAL',
  VIEW_CHANGE: 'VIEW_CHANGE',
  RECOVERING: 'RECOVERING'
};

class VROpEntry {
  constructor(viewNumber, opNumber, request) {
    this.viewNumber = viewNumber;
    this.opNumber = opNumber;
    this.request = request;
    this.committed = false;
  }
}

class ViewstampedNode {
  constructor(nodeId, configuration = [], options = {}) {
    this.nodeId = nodeId;
    this.configuration = configuration; // Array of node IDs ordered by rank
    this.logger = getLogger(`vr:${nodeId}`);

    this.quorumSize = Math.floor(this.configuration.length / 2) + 1;
    this.status = VRStatus.NORMAL;

    this.viewNumber = 0;
    this.opNumber = 0;
    this.commitNumber = 0;

    this.log = []; // Array of VROpEntry
    this.clientTable = new Map(); // clientId -> { lastReqNumber, lastResult }
    this.stateMachine = new Map();

    // View-Change State
    this.doViewChangeMessages = new Map(); // nodeId -> DoViewChangePayload

    // RPC Transport Hook
    this.sendRpc = options.sendRpc || null;
  }

  get isPrimary() {
    // Primary is deterministically chosen: configuration[viewNumber % configuration.length]
    const primaryIdx = this.viewNumber % this.configuration.length;
    return this.configuration[primaryIdx] === this.nodeId;
  }

  get primaryId() {
    const primaryIdx = this.viewNumber % this.configuration.length;
    return this.configuration[primaryIdx];
  }

  /**
   * Client request received by primary in NORMAL mode
   */
  async handleClientRequest(clientId, reqNumber, command) {
    if (!this.isPrimary) {
      throw new Error(`Not the primary in view ${this.viewNumber}. Primary is ${this.primaryId}`);
    }
    if (this.status !== VRStatus.NORMAL) {
      throw new Error(`Node not in NORMAL state (current status: ${this.status})`);
    }

    // Check duplicate in client table
    const clientRecord = this.clientTable.get(clientId);
    if (clientRecord && clientRecord.lastReqNumber >= reqNumber) {
      return clientRecord.lastResult; // Duplicate idempotent response
    }

    this.opNumber++;
    const entry = new VROpEntry(this.viewNumber, this.opNumber, { clientId, reqNumber, command });
    this.log.push(entry);

    this.logger.info(`Primary accepted op #${this.opNumber} in view ${this.viewNumber}`);

    // Broadcast Prepare to backup replicas
    const acks = new Set([this.nodeId]);
    const backups = this.configuration.filter(id => id !== this.nodeId);

    const preparePromises = backups.map(async (backupId) => {
      try {
        if (this.sendRpc) {
          const res = await this.sendRpc(backupId, 'VR_PREPARE', {
            viewNumber: this.viewNumber,
            opNumber: this.opNumber,
            request: entry.request,
            commitNumber: this.commitNumber
          });
          if (res && res.opNumber === this.opNumber) {
            acks.add(backupId);
          }
        }
      } catch (e) {}
    });

    await Promise.all(preparePromises);

    if (acks.size >= this.quorumSize) {
      // Commit op
      this.commitNumber = this.opNumber;
      entry.committed = true;
      const result = this._executeCommand(command);

      this.clientTable.set(clientId, { lastReqNumber: reqNumber, lastResult: result });

      // Notify backups of commit asynchronously
      backups.forEach(backupId => {
        if (this.sendRpc) {
          this.sendRpc(backupId, 'VR_COMMIT', {
            viewNumber: this.viewNumber,
            commitNumber: this.commitNumber
          }).catch(() => {});
        }
      });

      return result;
    }

    throw new Error(`Quorum not reached for op #${this.opNumber}`);
  }

  handlePrepareRPC(payload) {
    const { viewNumber, opNumber, request, commitNumber } = payload;

    if (viewNumber !== this.viewNumber || this.status !== VRStatus.NORMAL) {
      return { accepted: false, reason: 'View mismatch or not normal' };
    }

    // Log append
    this.opNumber = opNumber;
    const entry = new VROpEntry(viewNumber, opNumber, request);
    this.log.push(entry);

    // Advance commit number if primary reported newer commit
    if (commitNumber > this.commitNumber) {
      while (this.commitNumber < commitNumber && this.commitNumber < this.log.length) {
        this.commitNumber++;
        const committedEntry = this.log[this.commitNumber - 1];
        if (committedEntry) {
          committedEntry.committed = true;
          this._executeCommand(committedEntry.request.command);
        }
      }
    }

    return { accepted: true, opNumber: this.opNumber, from: this.nodeId };
  }

  handleCommitRPC(payload) {
    const { viewNumber, commitNumber } = payload;
    if (viewNumber === this.viewNumber) {
      while (this.commitNumber < commitNumber && this.commitNumber < this.log.length) {
        this.commitNumber++;
        const entry = this.log[this.commitNumber - 1];
        if (entry) {
          entry.committed = true;
          this._executeCommand(entry.request.command);
        }
      }
    }
    return { acked: true };
  }

  /**
   * View Change Protocol: Initiated when backup detects primary heartbeat failure
   */
  async startViewChange(newViewNumber) {
    this.status = VRStatus.VIEW_CHANGE;
    this.viewNumber = Math.max(this.viewNumber + 1, newViewNumber);
    this.logger.warn(`Node ${this.nodeId} starting View Change to View ${this.viewNumber}`);

    this.doViewChangeMessages.clear();
    const selfDVC = {
      viewNumber: this.viewNumber,
      log: this.log,
      latestOp: this.opNumber,
      commitNumber: this.commitNumber,
      from: this.nodeId
    };
    this.doViewChangeMessages.set(this.nodeId, selfDVC);

    const newPrimary = this.primaryId;
    if (newPrimary === this.nodeId) {
      // Self is new primary; wait for DoViewChange messages
      return;
    }

    // Send DoViewChange to new primary
    if (this.sendRpc) {
      this.sendRpc(newPrimary, 'VR_DO_VIEW_CHANGE', selfDVC).catch(() => {});
    }
  }

  async handleDoViewChangeRPC(payload) {
    const { viewNumber, from } = payload;
    if (viewNumber === this.viewNumber && this.isPrimary && this.status === VRStatus.VIEW_CHANGE) {
      this.doViewChangeMessages.set(from, payload);

      if (this.doViewChangeMessages.size >= this.quorumSize) {
        // Elect most up-to-date log
        let bestLog = this.log;
        let maxOp = this.opNumber;

        for (const msg of this.doViewChangeMessages.values()) {
          if (msg.latestOp > maxOp) {
            maxOp = msg.latestOp;
            bestLog = msg.log;
          }
        }

        this.log = bestLog;
        this.opNumber = maxOp;
        this.status = VRStatus.NORMAL;
        this.logger.info(`Node ${this.nodeId} successfully activated as Primary for View ${this.viewNumber} with op #${this.opNumber}`);

        // Broadcast StartView to all replicas
        this.configuration.forEach(peerId => {
          if (peerId !== this.nodeId && this.sendRpc) {
            this.sendRpc(peerId, 'VR_START_VIEW', {
              viewNumber: this.viewNumber,
              log: this.log,
              opNumber: this.opNumber,
              commitNumber: this.commitNumber
            }).catch(() => {});
          }
        });
      }
    }
    return { received: true };
  }

  handleStartViewRPC(payload) {
    const { viewNumber, log, opNumber, commitNumber } = payload;
    if (viewNumber >= this.viewNumber) {
      this.viewNumber = viewNumber;
      this.log = log;
      this.opNumber = opNumber;
      this.commitNumber = commitNumber;
      this.status = VRStatus.NORMAL;
      this.logger.info(`Node ${this.nodeId} entered View ${this.viewNumber} under Primary ${this.primaryId}`);
      return { accepted: true };
    }
    return { accepted: false };
  }

  _executeCommand(command) {
    if (!command) return null;
    if (command.op === 'SET') {
      this.stateMachine.set(command.key, command.value);
      return { success: true, key: command.key, value: command.value };
    } else if (command.op === 'DELETE') {
      const deleted = this.stateMachine.delete(command.key);
      return { success: deleted };
    }
    return null;
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      viewNumber: this.viewNumber,
      status: this.status,
      isPrimary: this.isPrimary,
      primaryId: this.primaryId,
      opNumber: this.opNumber,
      commitNumber: this.commitNumber,
      logLength: this.log.length,
      stateMachineSize: this.stateMachine.size
    };
  }
}

module.exports = {
  VRStatus,
  VROpEntry,
  ViewstampedNode
};
