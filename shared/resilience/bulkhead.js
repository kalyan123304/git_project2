/**
 * NEXUSDIST Resilience - Bulkhead Isolation Pattern
 * Isolates critical resources by restricting concurrent executions and limiting queue capacity
 */

const { getLogger } = require('../utils/logger');

class Bulkhead {
  constructor(name, options = {}) {
    this.name = name;
    this.maxConcurrent = options.maxConcurrent || 10;
    this.maxQueue = options.maxQueue || 50;
    this.logger = getLogger(`bulkhead:${name}`);

    this.activeExecutions = 0;
    this.queue = [];
    this.metrics = {
      totalExecuted: 0,
      totalRejected: 0,
      totalQueued: 0
    };
  }

  async execute(action) {
    if (this.activeExecutions < this.maxConcurrent) {
      return this._runAction(action);
    }

    if (this.queue.length >= this.maxQueue) {
      this.metrics.totalRejected++;
      this.logger.warn(`Bulkhead '${this.name}' rejected request: concurrency (${this.maxConcurrent}) and queue (${this.maxQueue}) saturated`);
      throw new Error(`Bulkhead '${this.name}' saturated: request rejected`);
    }

    this.metrics.totalQueued++;
    return new Promise((resolve, reject) => {
      this.queue.push({
        action,
        resolve,
        reject,
        queuedAt: Date.now()
      });
    });
  }

  async _runAction(action) {
    this.activeExecutions++;
    this.metrics.totalExecuted++;

    try {
      const result = await action();
      return result;
    } finally {
      this.activeExecutions--;
      this._drainQueue();
    }
  }

  _drainQueue() {
    if (this.queue.length > 0 && this.activeExecutions < this.maxConcurrent) {
      const item = this.queue.shift();
      this._runAction(item.action)
        .then(item.resolve)
        .catch(item.reject);
    }
  }

  getSnapshot() {
    return {
      name: this.name,
      activeExecutions: this.activeExecutions,
      maxConcurrent: this.maxConcurrent,
      queuedRequests: this.queue.length,
      maxQueue: this.maxQueue,
      metrics: { ...this.metrics }
    };
  }
}

module.exports = Bulkhead;
