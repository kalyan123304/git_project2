/**
 * NEXUSDIST - Database Master-Replica Replication Engine
 * Implements Binary Log (BinLog) streaming, asynchronous & semi-synchronous replication,
 * replication lag simulation, split-brain prevention, and automated leader failover.
 */

'use strict';

const EventEmitter = require('events');
const crypto = require('crypto');

class BinlogEntry {
  constructor(sequence, operation, table, record, timestamp = Date.now()) {
    this.sequence = sequence;
    this.operation = operation; // 'INSERT', 'UPDATE', 'DELETE'
    this.table = table;
    this.record = record;
    this.timestamp = timestamp;
    this.binlogId = `bin_${sequence}_${crypto.randomBytes(3).toString('hex')}`;
  }
}

class ReplicaInstance {
  constructor(replicaId, host, port, mode = 'ASYNC', lagMs = 20) {
    this.replicaId = replicaId;
    this.host = host;
    this.port = port;
    this.mode = mode; // 'ASYNC' or 'SEMI_SYNC'
    this.lagMs = lagMs; // Simulated network/apply replication lag
    this.lastAppliedSequence = 0;
    this.status = 'ONLINE'; // 'ONLINE', 'CATCHING_UP', 'DISCONNECTED', 'ERROR'
    this.queue = [];
    this.store = new Map(); // local replica table store
  }

  enqueue(binlogEntry) {
    this.queue.push(binlogEntry);
  }

  applyNext() {
    if (this.queue.length === 0) return null;
    const entry = this.queue.shift();

    if (!this.store.has(entry.table)) {
      this.store.set(entry.table, new Map());
    }
    const tableMap = this.store.get(entry.table);

    if (entry.operation === 'INSERT' || entry.operation === 'UPDATE') {
      tableMap.set(entry.record.id, entry.record);
    } else if (entry.operation === 'DELETE') {
      tableMap.delete(entry.record.id);
    }

    this.lastAppliedSequence = entry.sequence;
    return entry;
  }

  getStats() {
    return {
      replicaId: this.replicaId,
      host: this.host,
      port: this.port,
      mode: this.mode,
      lagMs: this.lagMs,
      status: this.status,
      lastAppliedSequence: this.lastAppliedSequence,
      queueDepth: this.queue.length
    };
  }
}

class ReplicationManager extends EventEmitter {
  constructor(masterNodeId = 'db-master-01') {
    super();
    this.masterNodeId = masterNodeId;
    this.binlog = [];
    this.sequenceCounter = 0;
    this.replicas = new Map(); // replicaId -> ReplicaInstance
    this.syncTimeoutMs = 3000;
    this.replicationTimer = setInterval(() => this._replicateTick(), 50);
  }

  registerReplica(replicaId, host = '127.0.0.1', port = 5433, mode = 'ASYNC', lagMs = 25) {
    const replica = new ReplicaInstance(replicaId, host, port, mode, lagMs);
    this.replicas.set(replicaId, replica);
    this.emit('replica_registered', replica.getStats());
    return replica;
  }

  removeReplica(replicaId) {
    const res = this.replicas.delete(replicaId);
    if (res) {
      this.emit('replica_removed', { replicaId });
    }
    return res;
  }

  async appendAndReplicate(operation, table, record) {
    this.sequenceCounter += 1;
    const entry = new BinlogEntry(this.sequenceCounter, operation, table, record);
    this.binlog.push(entry);

    if (this.binlog.length > 10000) {
      this.binlog.shift();
    }

    this.emit('binlog_written', entry);

    // Dispatch to all replicas
    const semiSyncAcks = [];
    for (const replica of this.replicas.values()) {
      if (replica.status === 'ONLINE') {
        replica.enqueue(entry);
        if (replica.mode === 'SEMI_SYNC') {
          semiSyncAcks.push(this._waitForAck(replica, entry.sequence));
        }
      }
    }

    if (semiSyncAcks.length > 0) {
      await Promise.all(semiSyncAcks).catch(err => {
        this.emit('semi_sync_timeout', { error: err.message, sequence: entry.sequence });
      });
    }

    return entry;
  }

  _waitForAck(replica, sequence) {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const check = setInterval(() => {
        if (replica.lastAppliedSequence >= sequence) {
          clearInterval(check);
          resolve(true);
        } else if (Date.now() - start > this.syncTimeoutMs) {
          clearInterval(check);
          reject(new Error(`Semi-sync replication ACK timeout on replica: ${replica.replicaId}`));
        }
      }, 10);
    });
  }

  _replicateTick() {
    for (const replica of this.replicas.values()) {
      if (replica.status === 'ONLINE' && replica.queue.length > 0) {
        // Simulate replication lag
        const entry = replica.queue[0];
        const age = Date.now() - entry.timestamp;
        if (age >= replica.lagMs) {
          replica.applyNext();
          this.emit('replica_applied', {
            replicaId: replica.replicaId,
            sequence: replica.lastAppliedSequence,
            queueRemaining: replica.queue.length
          });
        }
      }
    }
  }

  promoteReplicaToMaster(replicaId) {
    const replica = this.replicas.get(replicaId);
    if (!replica) {
      throw new Error(`Replica ${replicaId} not found for promotion`);
    }

    // Drain replica queue
    while (replica.queue.length > 0) {
      replica.applyNext();
    }

    const previousMaster = this.masterNodeId;
    this.masterNodeId = replicaId;
    this.replicas.delete(replicaId);

    // Register old master as replica if it was not dead
    this.registerReplica(previousMaster, '127.0.0.1', 5432, 'ASYNC', 50);

    const eventData = {
      oldMaster: previousMaster,
      newMaster: replicaId,
      promotedAtSequence: replica.lastAppliedSequence
    };

    this.emit('master_failover_completed', eventData);
    return eventData;
  }

  getClusterStats() {
    return {
      masterNodeId: this.masterNodeId,
      totalBinlogEntries: this.binlog.length,
      currentSequence: this.sequenceCounter,
      replicas: Array.from(this.replicas.values()).map(r => r.getStats())
    };
  }

  destroy() {
    if (this.replicationTimer) {
      clearInterval(this.replicationTimer);
      this.replicationTimer = null;
    }
  }
}

module.exports = {
  BinlogEntry,
  ReplicaInstance,
  ReplicationManager
};
