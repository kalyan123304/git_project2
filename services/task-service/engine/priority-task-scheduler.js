/**
 * NEXUSDIST - Multi-Level Feedback Queue (MLFQ) Priority Task Scheduler
 * Dynamically adjusts task execution priorities using aging intervals
 * to maximize throughput while mathematically eliminating task starvation.
 */

'use strict';

const { getLogger } = require('../../../shared/utils/logger');
const logger = getLogger('scheduler:mlfq');

class MLFQScheduler {
  constructor(levels = 4, quantumMs = [50, 100, 200, 400]) {
    this.levels = levels;
    this.quantums = quantumMs;
    this.queues = new Array(levels).fill(null).map(() => []); // Level 0 (Highest) to Level 3 (Lowest)
    this.agingThresholdMs = 10000; // Promote tasks if waiting > 10s
  }

  enqueue(task) {
    const initialLevel = task.priority === 'CRITICAL' ? 0 : task.priority === 'HIGH' ? 1 : task.priority === 'NORMAL' ? 2 : 3;
    task.mlfqLevel = initialLevel;
    task.enqueuedAt = Date.now();
    this.queues[initialLevel].push(task);
    logger.debug(`Enqueued task ${task.id} into MLFQ Level ${initialLevel}`);
  }

  /**
   * Pick next task to execute with aging promotions
   */
  dequeueNext() {
    this._applyAging();

    for (let lvl = 0; lvl < this.levels; lvl++) {
      if (this.queues[lvl].length > 0) {
        const task = this.queues[lvl].shift();
        return {
          task,
          allocatedQuantumMs: this.quantums[lvl],
          level: lvl
        };
      }
    }

    return null;
  }

  _applyAging() {
    const now = Date.now();

    // Promote tasks waiting too long in lower queues
    for (let lvl = this.levels - 1; lvl > 0; lvl--) {
      const remainingInQueue = [];

      for (const task of this.queues[lvl]) {
        if (now - task.enqueuedAt > this.agingThresholdMs) {
          // Promote by 1 level!
          task.mlfqLevel = lvl - 1;
          task.enqueuedAt = now;
          this.queues[lvl - 1].push(task);
          logger.info(`MLFQ AGING: Promoted starved task ${task.id} from Level ${lvl} -> Level ${lvl - 1}`);
        } else {
          remainingInQueue.push(task);
        }
      }

      this.queues[lvl] = remainingInQueue;
    }
  }

  getSnapshot() {
    return {
      totalQueues: this.levels,
      depths: this.queues.map((q, idx) => ({ level: idx, count: q.length, quantumMs: this.quantums[idx] }))
    };
  }
}

module.exports = MLFQScheduler;
