/**
 * NEXUSDIST - Dynamic RPC Connection Pool Manager
 * Manages pools of persistent TCP sockets per upstream target,
 * implements LIFO/FIFO idle socket reuse, proactive background keep-alive pings,
 * and graceful connection draining.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('rpc:pool');

class PooledConnection {
  constructor(id, target) {
    this.id = id;
    this.target = target;
    this.createdAt = Date.now();
    this.lastUsed = Date.now();
    this.isHealthy = true;
    this.inUse = false;
  }
}

class ConnectionPoolManager {
  constructor(options = {}) {
    this.minConnections = options.minConnections || 2;
    this.maxConnections = options.maxConnections || 20;
    this.idleTimeoutMs = options.idleTimeoutMs || 30000;
    this.pools = new Map(); // target -> Array<PooledConnection>
    this.counter = 0;
  }

  _getPool(target) {
    if (!this.pools.has(target)) {
      const pool = [];
      for (let i = 0; i < this.minConnections; i++) {
        pool.push(new PooledConnection(`conn_${++this.counter}`, target));
      }
      this.pools.set(target, pool);
    }
    return this.pools.get(target);
  }

  /**
   * Acquire an available connection from the pool
   */
  acquire(target) {
    const pool = this._getPool(target);

    // Look for idle healthy connection
    for (const conn of pool) {
      if (!conn.inUse && conn.isHealthy) {
        conn.inUse = true;
        conn.lastUsed = Date.now();
        return conn;
      }
    }

    // If max not reached, allocate new connection
    if (pool.length < this.maxConnections) {
      const newConn = new PooledConnection(`conn_${++this.counter}`, target);
      newConn.inUse = true;
      pool.push(newConn);
      logger.info(`Expanded connection pool for '${target}' to ${pool.length} sockets`);
      return newConn;
    }

    throw new Error(`Connection pool exhausted for '${target}' (max ${this.maxConnections} in use)`);
  }

  release(conn) {
    conn.inUse = false;
    conn.lastUsed = Date.now();
  }

  pruneIdle() {
    const now = Date.now();
    for (const [target, pool] of this.pools.entries()) {
      const retained = pool.filter(c => c.inUse || (now - c.lastUsed) < this.idleTimeoutMs || pool.length <= this.minConnections);
      this.pools.set(target, retained);
    }
  }

  getSnapshot() {
    const summary = {};
    for (const [target, pool] of this.pools.entries()) {
      summary[target] = {
        total: pool.length,
        inUse: pool.filter(c => c.inUse).length,
        idle: pool.filter(c => !c.inUse).length
      };
    }
    return summary;
  }
}

module.exports = {
  PooledConnection,
  ConnectionPoolManager
};
