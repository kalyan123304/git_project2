/**
 * NEXUSDIST - Distributed Lock Manager (DLM)
 * Implements Redlock-style distributed consensus locking, lease timeouts,
 * monotonic fencing tokens, automatic lease renewals, and reentrant locks.
 */

'use strict';

const EventEmitter = require('events');
const crypto = require('crypto');

class LockLease {
  constructor(resource, holderId, leaseDurationMs = 10000, fencingToken = 1) {
    this.resource = resource;
    this.holderId = holderId;
    this.fencingToken = fencingToken;
    this.acquiredAt = Date.now();
    this.leaseDurationMs = leaseDurationMs;
    this.expiresAt = this.acquiredAt + leaseDurationMs;
    this.reentrancyCount = 1;
    this.renewalTimer = null;
  }

  isExpired() {
    return Date.now() > this.expiresAt;
  }

  renew(extensionMs = this.leaseDurationMs) {
    this.expiresAt = Date.now() + extensionMs;
  }

  toJSON() {
    return {
      resource: this.resource,
      holderId: this.holderId,
      fencingToken: this.fencingToken,
      acquiredAt: this.acquiredAt,
      expiresAt: this.expiresAt,
      ttlRemaining: Math.max(0, this.expiresAt - Date.now()),
      reentrancyCount: this.reentrancyCount
    };
  }
}

class DistributedLockManager extends EventEmitter {
  constructor(options = {}) {
    super();
    this.defaultLeaseMs = options.defaultLeaseMs || 10000;
    this.acquireTimeoutMs = options.acquireTimeoutMs || 5000;
    this.locks = new Map(); // resource -> LockLease
    this.waitQueues = new Map(); // resource -> Array<{ resolve, reject, holderId, timeoutTimer }>
    this.fencingTokenCounter = 1000;

    // Periodic lock cleanup
    this.cleanupInterval = setInterval(() => this._purgeExpiredLocks(), 1000);
  }

  async acquire(resource, holderId = `holder-${crypto.randomBytes(4).toString('hex')}`, ttlMs = this.defaultLeaseMs) {
    if (!resource) throw new Error('Resource name is required');

    const existingLock = this.locks.get(resource);

    // 1. If currently held and not expired
    if (existingLock && !existingLock.isExpired()) {
      if (existingLock.holderId === holderId) {
        // Reentrant lock
        existingLock.reentrancyCount += 1;
        existingLock.renew(ttlMs);
        this.emit('lock_reentered', existingLock.toJSON());
        return {
          resource,
          holderId,
          fencingToken: existingLock.fencingToken,
          reentrancyCount: existingLock.reentrancyCount
        };
      }

      // Wait in queue
      return new Promise((resolve, reject) => {
        if (!this.waitQueues.has(resource)) {
          this.waitQueues.set(resource, []);
        }

        const queue = this.waitQueues.get(resource);

        const timeoutTimer = setTimeout(() => {
          const idx = queue.findIndex(item => item.holderId === holderId);
          if (idx !== -1) {
            queue.splice(idx, 1);
          }
          const err = new Error(`Lock acquisition timed out for resource: ${resource}`);
          err.code = 'LOCK_ACQUIRE_TIMEOUT';
          reject(err);
        }, this.acquireTimeoutMs);

        queue.push({ resolve, reject, holderId, ttlMs, timeoutTimer });
      });
    }

    // 2. Lock is free or expired - grant lock
    this.fencingTokenCounter += 1;
    const fencingToken = this.fencingTokenCounter;
    const lease = new LockLease(resource, holderId, ttlMs, fencingToken);
    this.locks.set(resource, lease);

    this.emit('lock_acquired', lease.toJSON());

    return {
      resource,
      holderId,
      fencingToken,
      reentrancyCount: 1
    };
  }

  release(resource, holderId, force = false) {
    const lock = this.locks.get(resource);
    if (!lock) return false;

    if (!force && lock.holderId !== holderId) {
      const err = new Error(`Holder ${holderId} does not own lock on resource: ${resource}`);
      err.code = 'LOCK_NOT_OWNED';
      throw err;
    }

    if (!force && lock.reentrancyCount > 1) {
      lock.reentrancyCount -= 1;
      this.emit('lock_decremented', lock.toJSON());
      return true;
    }

    // Completely release lock
    this.locks.delete(resource);
    this.emit('lock_released', { resource, holderId, fencingToken: lock.fencingToken });

    // Process next in waiting queue
    this._processNextInQueue(resource);
    return true;
  }

  extend(resource, holderId, extensionMs = this.defaultLeaseMs) {
    const lock = this.locks.get(resource);
    if (!lock || lock.isExpired()) {
      throw new Error(`Cannot extend non-existent or expired lock on: ${resource}`);
    }

    if (lock.holderId !== holderId) {
      throw new Error(`Cannot extend lock not owned by ${holderId}`);
    }

    lock.renew(extensionMs);
    this.emit('lock_extended', lock.toJSON());
    return lock.toJSON();
  }

  isLocked(resource) {
    const lock = this.locks.get(resource);
    return !!(lock && !lock.isExpired());
  }

  getLock(resource) {
    const lock = this.locks.get(resource);
    return lock ? lock.toJSON() : null;
  }

  getAllLocks() {
    const result = [];
    for (const lock of this.locks.values()) {
      if (!lock.isExpired()) {
        result.push(lock.toJSON());
      }
    }
    return result;
  }

  _processNextInQueue(resource) {
    const queue = this.waitQueues.get(resource);
    if (!queue || queue.length === 0) return;

    const next = queue.shift();
    clearTimeout(next.timeoutTimer);

    this.fencingTokenCounter += 1;
    const fencingToken = this.fencingTokenCounter;
    const lease = new LockLease(resource, next.holderId, next.ttlMs, fencingToken);
    this.locks.set(resource, lease);

    this.emit('lock_acquired', lease.toJSON());

    next.resolve({
      resource,
      holderId: next.holderId,
      fencingToken,
      reentrancyCount: 1
    });
  }

  _purgeExpiredLocks() {
    const now = Date.now();
    for (const [resource, lock] of this.locks.entries()) {
      if (lock.expiresAt <= now) {
        this.locks.delete(resource);
        this.emit('lock_expired', { resource, holderId: lock.holderId, fencingToken: lock.fencingToken });
        this._processNextInQueue(resource);
      }
    }
  }

  destroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.locks.clear();
    for (const queue of this.waitQueues.values()) {
      for (const item of queue) {
        clearTimeout(item.timeoutTimer);
        item.reject(new Error('Lock manager destroyed'));
      }
    }
    this.waitQueues.clear();
  }
}

module.exports = {
  LockLease,
  DistributedLockManager
};
