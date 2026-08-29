/**
 * NEXUSDIST - Distributed Double-Barrier Synchronization Engine
 * Blocks parallel worker nodes at stage boundaries until all $N$ workers arrive,
 * then allows all workers to enter, compute, and synchronize at the leave barrier.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('coordination:barrier');

class DistributedDoubleBarrier {
  constructor(barrierName, threshold = 4, timeoutMs = 10000) {
    this.name = barrierName;
    this.threshold = threshold; // Number of required participants
    this.timeoutMs = timeoutMs;

    this.enteredWorkers = new Map(); // workerId -> { resolve, reject, timestamp }
    this.leftWorkers = new Map();    // workerId -> { resolve, reject, timestamp }

    this.stage = 'WAITING_ENTER'; // 'WAITING_ENTER', 'ENTERED', 'WAITING_LEAVE', 'LEFT'
  }

  /**
   * Worker calls enter(): Blocks until threshold workers arrive
   */
  async enter(workerId) {
    logger.info(`Worker '${workerId}' arrived at Enter Barrier '${this.name}' (${this.enteredWorkers.size + 1}/${this.threshold})`);

    if (this.enteredWorkers.size + 1 >= this.threshold) {
      // Threshold reached! Release all waiting workers
      this.stage = 'ENTERED';
      logger.info(`🎉 Barrier '${this.name}' PASSED! All ${this.threshold} workers synchronized at enter.`);

      for (const [id, entry] of this.enteredWorkers.entries()) {
        entry.resolve({ status: 'BARRIER_ENTERED', workerId: id });
      }
      this.enteredWorkers.clear();
      return { status: 'BARRIER_ENTERED', workerId };
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.enteredWorkers.delete(workerId);
        reject(new Error(`Barrier '${this.name}' timed out waiting for all participants`));
      }, this.timeoutMs);

      this.enteredWorkers.set(workerId, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
        timestamp: Date.now()
      });
    });
  }

  /**
   * Worker calls leave(): Blocks until all workers finish computation and arrive at leave gate
   */
  async leave(workerId) {
    logger.info(`Worker '${workerId}' arrived at Leave Barrier '${this.name}' (${this.leftWorkers.size + 1}/${this.threshold})`);

    if (this.leftWorkers.size + 1 >= this.threshold) {
      this.stage = 'LEFT';
      logger.info(`🎉 Leave Barrier '${this.name}' CLEARED! All ${this.threshold} workers completed execution.`);

      for (const [id, entry] of this.leftWorkers.entries()) {
        entry.resolve({ status: 'BARRIER_CLEARED', workerId: id });
      }
      this.leftWorkers.clear();
      this.stage = 'WAITING_ENTER'; // Reset for next iteration
      return { status: 'BARRIER_CLEARED', workerId };
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.leftWorkers.delete(workerId);
        reject(new Error(`Leave barrier '${this.name}' timed out`));
      }, this.timeoutMs);

      this.leftWorkers.set(workerId, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
        timestamp: Date.now()
      });
    });
  }
}

module.exports = DistributedDoubleBarrier;
