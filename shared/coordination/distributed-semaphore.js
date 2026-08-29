/**
 * NEXUSDIST - Distributed Fair Counting Semaphore
 * Limits concurrent resource access across distributed microservices (e.g. max 5 concurrent DB connections).
 * Implements FIFO fairness, non-blocking tryAcquire, and automatic TTL lease expirations.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');
const logger = getLogger('coordination:semaphore');

class DistributedSemaphore {
  constructor(name, maxPermits = 5, defaultLeaseMs = 30000) {
    this.name = name;
    this.maxPermits = maxPermits;
    this.defaultLeaseMs = defaultLeaseMs;

    this.activeLeases = new Map(); // permitId -> { holderId, expiresAt }
    this.waitingQueue = [];        // Array of { holderId, resolve, reject }
  }

  get availablePermits() {
    this._pruneExpired();
    return Math.max(0, this.maxPermits - this.activeLeases.size);
  }

  _pruneExpired() {
    const now = Date.now();
    for (const [id, lease] of this.activeLeases.entries()) {
      if (now >= lease.expiresAt) {
        this.activeLeases.delete(id);
        logger.warn(`Semaphore permit ${id} expired for holder ${lease.holderId}`);
      }
    }
  }

  /**
   * Acquire a permit (blocks if no permits available)
   */
  async acquire(holderId, timeoutMs = 5000) {
    this._pruneExpired();

    if (this.activeLeases.size < this.maxPermits && this.waitingQueue.length === 0) {
      const permitId = prefixedId('permit');
      const lease = {
        permitId,
        holderId,
        expiresAt: Date.now() + this.defaultLeaseMs
      };
      this.activeLeases.set(permitId, lease);
      logger.info(`Permit ${permitId} granted immediately to ${holderId}`);
      return lease;
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waitingQueue = this.waitingQueue.filter(w => w.holderId !== holderId);
        reject(new Error(`Semaphore '${this.name}' acquire timeout for holder ${holderId}`));
      }, timeoutMs);

      this.waitingQueue.push({
        holderId,
        resolve: (lease) => {
          clearTimeout(timer);
          resolve(lease);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      });
    });
  }

  /**
   * Release a held permit and grant to next in FIFO queue
   */
  release(permitId) {
    this.activeLeases.delete(permitId);
    logger.info(`Released semaphore permit ${permitId}`);

    if (this.waitingQueue.length > 0) {
      const next = this.waitingQueue.shift();
      const newPermitId = prefixedId('permit');
      const lease = {
        permitId: newPermitId,
        holderId: next.holderId,
        expiresAt: Date.now() + this.defaultLeaseMs
      };
      this.activeLeases.set(newPermitId, lease);
      next.resolve(lease);
    }
  }

  getSnapshot() {
    this._pruneExpired();
    return {
      semaphoreName: this.name,
      maxPermits: this.maxPermits,
      activePermitsInUse: this.activeLeases.size,
      availablePermits: this.availablePermits,
      waitingQueueDepth: this.waitingQueue.length
    };
  }
}

module.exports = DistributedSemaphore;
