/**
 * NEXUSDIST - Dynamo-Style Quorum & Tunable Consistency Engine
 * Implements N-W-R tunable consistency levels (ONE, QUORUM, ALL, LOCAL_QUORUM),
 * Sloppy Quorums with Hinted Handoff, and Read Repair for high availability.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('storage:quorum');

const ConsistencyLevel = {
  ONE: 'ONE',
  QUORUM: 'QUORUM',
  ALL: 'ALL',
  LOCAL_QUORUM: 'LOCAL_QUORUM'
};

class QuorumReplica {
  constructor(nodeId, address) {
    this.nodeId = nodeId;
    this.address = address;
    this.storage = new Map(); // key -> { value, version, timestamp }
    this.isOnline = true;
  }

  write(key, value, version, timestamp) {
    if (!this.isOnline) throw new Error(`Replica ${this.nodeId} is offline`);
    const current = this.storage.get(key);
    if (!current || timestamp >= current.timestamp) {
      this.storage.set(key, { value, version, timestamp });
      return true;
    }
    return false; // Stale write ignored
  }

  read(key) {
    if (!this.isOnline) throw new Error(`Replica ${this.nodeId} is offline`);
    return this.storage.get(key) || null;
  }
}

class QuorumCoordinator {
  constructor(options = {}) {
    this.N = options.replicationFactor || 3; // Total replicas
    this.replicas = new Map();              // nodeId -> QuorumReplica
    this.hintedHandoffBuffer = new Map();   // replicaId -> Array<{ key, value, version, timestamp }>
  }

  addReplica(nodeId, address) {
    const rep = new QuorumReplica(nodeId, address);
    this.replicas.set(nodeId, rep);
    return rep;
  }

  _getRequiredAcks(consistencyLevel) {
    if (consistencyLevel === ConsistencyLevel.ONE) return 1;
    if (consistencyLevel === ConsistencyLevel.ALL) return this.N;
    // QUORUM = floor(N / 2) + 1
    return Math.floor(this.N / 2) + 1;
  }

  /**
   * Quorum Write Operation
   */
  async write(key, value, consistencyLevel = ConsistencyLevel.QUORUM) {
    const requiredAcks = this._getRequiredAcks(consistencyLevel);
    const timestamp = Date.now();
    const version = timestamp;

    let successfulAcks = 0;
    const activeReplicas = Array.from(this.replicas.values());

    const writePromises = activeReplicas.map(async (replica) => {
      try {
        if (replica.isOnline) {
          replica.write(key, value, version, timestamp);
          successfulAcks++;
        } else {
          // Store in Hinted Handoff buffer
          this._bufferHint(replica.nodeId, { key, value, version, timestamp });
        }
      } catch (err) {
        this._bufferHint(replica.nodeId, { key, value, version, timestamp });
      }
    });

    await Promise.all(writePromises);

    if (successfulAcks >= requiredAcks) {
      logger.info(`Quorum write satisfied (${successfulAcks}/${requiredAcks} acks) for key '${key}' at level ${consistencyLevel}`);
      return { success: true, key, version, acks: successfulAcks, consistencyLevel };
    }

    throw new Error(`Write failed: obtained ${successfulAcks}/${requiredAcks} acks required for ${consistencyLevel}`);
  }

  /**
   * Quorum Read Operation with Read Repair
   */
  async read(key, consistencyLevel = ConsistencyLevel.QUORUM) {
    const requiredAcks = this._getRequiredAcks(consistencyLevel);
    const responses = [];
    const activeReplicas = Array.from(this.replicas.values());

    for (const replica of activeReplicas) {
      try {
        if (replica.isOnline) {
          const data = replica.read(key);
          if (data) responses.push({ replica, data });
          if (responses.length >= requiredAcks) break;
        }
      } catch (e) {}
    }

    if (responses.length < requiredAcks && responses.length === 0) {
      return null;
    }

    // Find newest version among responses (LWW rule)
    responses.sort((a, b) => (b.data ? b.data.timestamp : 0) - (a.data ? a.data.timestamp : 0));
    const newest = responses[0].data;

    // Trigger asynchronous Read Repair if any replica was stale
    this._triggerReadRepair(key, newest, activeReplicas);

    return newest ? newest.value : null;
  }

  _triggerReadRepair(key, newestData, replicas) {
    if (!newestData) return;
    setImmediate(() => {
      for (const rep of replicas) {
        try {
          if (rep.isOnline) {
            const cur = rep.read(key);
            if (!cur || cur.timestamp < newestData.timestamp) {
              rep.write(key, newestData.value, newestData.version, newestData.timestamp);
              logger.debug(`Read repair executed for replica ${rep.nodeId} on key '${key}'`);
            }
          }
        } catch (e) {}
      }
    });
  }

  _bufferHint(nodeId, item) {
    if (!this.hintedHandoffBuffer.has(nodeId)) {
      this.hintedHandoffBuffer.set(nodeId, []);
    }
    this.hintedHandoffBuffer.get(nodeId).push(item);
  }

  flushHints(nodeId) {
    const hints = this.hintedHandoffBuffer.get(nodeId) || [];
    const replica = this.replicas.get(nodeId);

    if (replica && replica.isOnline && hints.length > 0) {
      let flushed = 0;
      for (const hint of hints) {
        replica.write(hint.key, hint.value, hint.version, hint.timestamp);
        flushed++;
      }
      this.hintedHandoffBuffer.set(nodeId, []);
      logger.info(`Flushed ${flushed} hinted handoff records to recovered replica ${nodeId}`);
      return flushed;
    }
    return 0;
  }
}

module.exports = {
  ConsistencyLevel,
  QuorumReplica,
  QuorumCoordinator
};
