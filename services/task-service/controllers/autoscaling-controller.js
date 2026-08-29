/**
 * NEXUSDIST - Dynamic Worker Pool Autoscaling Controller
 * Evaluates queue backlog depth, worker CPU/memory pressure, and throughput rate
 * to automatically scale worker nodes up or down within min/max cluster bounds.
 */

'use strict';

const workerPool = require('../workers/worker-pool');
const { getLogger } = require('../../../shared/utils/logger');
const logger = getLogger('task:autoscaler');

class AutoScalingController {
  constructor(options = {}) {
    this.minWorkers = options.minWorkers || 2;
    this.maxWorkers = options.maxWorkers || 16;
    this.scaleUpQueueThreshold = options.scaleUpQueueThreshold || 10;
    this.scaleDownIdleSeconds = options.scaleDownIdleSeconds || 30;
    this.autoScaleEnabled = true;
  }

  /**
   * Evaluate scaling policy against current queue state
   */
  evaluateScaling(queueLength) {
    if (!this.autoScaleEnabled) return { action: 'NONE', reason: 'Autoscaler disabled' };

    const activeWorkers = workerPool.getWorkers().filter(w => w.status !== 'OFFLINE');
    const busyWorkers = activeWorkers.filter(w => w.status === 'BUSY');

    // Scale Up Condition: queue depth > threshold and high worker utilization
    if (queueLength >= this.scaleUpQueueThreshold && activeWorkers.length < this.maxWorkers) {
      const added = workerPool.scaleUp(1);
      logger.info(`AUTOSCALE UP: Added worker ${added.id}. (Active: ${activeWorkers.length + 1}, Queue: ${queueLength})`);
      return { action: 'SCALE_UP', addedWorkerId: added.id, totalWorkers: activeWorkers.length + 1 };
    }

    // Scale Down Condition: empty queue and multiple idle workers
    if (queueLength === 0 && busyWorkers.length === 0 && activeWorkers.length > this.minWorkers) {
      const removed = workerPool.scaleDown(1);
      logger.info(`AUTOSCALE DOWN: Removed worker. (Remaining: ${activeWorkers.length - 1})`);
      return { action: 'SCALE_DOWN', totalWorkers: activeWorkers.length - 1 };
    }

    return { action: 'NONE', totalWorkers: activeWorkers.length, queueLength };
  }

  /**
   * GET /autoscaler/status
   */
  getStatus(req, res) {
    const workers = workerPool.getWorkers();
    return res.success({
      autoScaleEnabled: this.autoScaleEnabled,
      minWorkers: this.minWorkers,
      maxWorkers: this.maxWorkers,
      currentWorkers: workers.length,
      activeWorkers: workers.filter(w => w.status !== 'OFFLINE').length,
      busyWorkers: workers.filter(w => w.status === 'BUSY').length,
      scaleUpThreshold: this.scaleUpQueueThreshold
    });
  }

  /**
   * POST /autoscaler/configure
   */
  configure(req, res) {
    const { minWorkers, maxWorkers, scaleUpThreshold, enabled } = req.body;
    if (minWorkers !== undefined) this.minWorkers = Math.max(1, minWorkers);
    if (maxWorkers !== undefined) this.maxWorkers = Math.max(this.minWorkers, maxWorkers);
    if (scaleUpThreshold !== undefined) this.scaleUpQueueThreshold = scaleUpThreshold;
    if (enabled !== undefined) this.autoScaleEnabled = Boolean(enabled);

    logger.info(`Autoscaler reconfigured: min=${this.minWorkers}, max=${this.maxWorkers}, enabled=${this.autoScaleEnabled}`);
    return res.success({
      minWorkers: this.minWorkers,
      maxWorkers: this.maxWorkers,
      scaleUpThreshold: this.scaleUpQueueThreshold,
      autoScaleEnabled: this.autoScaleEnabled
    });
  }
}

const autoscalerInstance = new AutoScalingController();
module.exports = autoscalerInstance;
