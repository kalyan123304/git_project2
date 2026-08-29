/**
 * NEXUSDIST Database Connection Pool Simulator
 * Models pool sizing, connection checkout/release, latency, active leases, and leak detection
 */

const EventEmitter = require('events');
const { prefixedId } = require('../../shared/utils/id-generator');
const { getLogger } = require('../../shared/utils/logger');

class Connection {
  constructor(id, pool) {
    this.id = id;
    this.pool = pool;
    this.createdAt = Date.now();
    this.lastUsed = Date.now();
    this.queryCount = 0;
    this.inUse = false;
  }

  async query(sqlOrCollection, queryObj = {}) {
    this.lastUsed = Date.now();
    this.queryCount++;
    this.pool.metrics.totalQueries++;

    // Simulated query latency (1 - 15ms)
    const simulatedLatency = Math.floor(Math.random() * 14) + 1;
    await new Promise(r => setTimeout(r, simulatedLatency));

    return {
      connectionId: this.id,
      durationMs: simulatedLatency,
      timestamp: new Date().toISOString()
    };
  }

  release() {
    this.pool.releaseConnection(this);
  }
}

class ConnectionPool extends EventEmitter {
  constructor(options = {}) {
    super();
    this.maxConnections = options.maxConnections || 20;
    this.minConnections = options.minConnections || 5;
    this.acquireTimeoutMs = options.acquireTimeoutMs || 5000;
    this.idleTimeoutMs = options.idleTimeoutMs || 30000;
    this.logger = getLogger('db-pool');

    this.available = [];
    this.inUse = new Set();
    this.waitQueue = [];

    this.metrics = {
      totalCreated: 0,
      totalAcquired: 0,
      totalReleased: 0,
      totalTimeouts: 0,
      totalQueries: 0
    };

    // Initialize minimum pool connections
    for (let i = 0; i < this.minConnections; i++) {
      this._createConnection();
    }
  }

  _createConnection() {
    const conn = new Connection(prefixedId('conn'), this);
    this.available.push(conn);
    this.metrics.totalCreated++;
    return conn;
  }

  async acquire() {
    this.metrics.totalAcquired++;

    if (this.available.length > 0) {
      const conn = this.available.pop();
      conn.inUse = true;
      this.inUse.add(conn);
      return conn;
    }

    if (this.inUse.size < this.maxConnections) {
      const conn = this._createConnection();
      this.available.pop(); // Remove from available
      conn.inUse = true;
      this.inUse.add(conn);
      return conn;
    }

    // Wait for connection to be released
    return new Promise((resolve, reject) => {
      let timeoutId = null;

      const waiter = {
        resolve: (conn) => {
          if (timeoutId) clearTimeout(timeoutId);
          resolve(conn);
        },
        reject
      };

      if (this.acquireTimeoutMs > 0) {
        timeoutId = setTimeout(() => {
          const idx = this.waitQueue.indexOf(waiter);
          if (idx !== -1) {
            this.waitQueue.splice(idx, 1);
            this.metrics.totalTimeouts++;
            reject(new Error(`Connection pool acquire timeout (${this.acquireTimeoutMs}ms)`));
          }
        }, this.acquireTimeoutMs);
      }

      this.waitQueue.push(waiter);
    });
  }

  releaseConnection(conn) {
    if (!this.inUse.has(conn)) return;

    this.inUse.delete(conn);
    conn.inUse = false;
    this.metrics.totalReleased++;

    if (this.waitQueue.length > 0) {
      const nextWaiter = this.waitQueue.shift();
      conn.inUse = true;
      this.inUse.add(conn);
      nextWaiter.resolve(conn);
    } else {
      this.available.push(conn);
    }
  }

  getSnapshot() {
    return {
      maxConnections: this.maxConnections,
      minConnections: this.minConnections,
      availableCount: this.available.length,
      inUseCount: this.inUse.size,
      waitingCount: this.waitQueue.length,
      metrics: { ...this.metrics }
    };
  }
}

module.exports = ConnectionPool;
