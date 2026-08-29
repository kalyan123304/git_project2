/**
 * NEXUSDIST Distributed Worker Node Simulation
 * Autonomous compute worker executing priority tasks, reporting progress, and handling retries
 */

const EventEmitter = require('events');
const { getLogger } = require('../../../shared/utils/logger');
const { TaskStatus } = require('../../../shared/constants/task-status');
const TimeUtils = require('../../../shared/utils/time');

class WorkerNode extends EventEmitter {
  constructor(workerId, options = {}) {
    super();
    this.workerId = workerId;
    this.status = 'IDLE'; // 'IDLE', 'BUSY', 'OFFLINE', 'ERROR'
    this.currentTask = null;
    this.logger = getLogger(`worker:${workerId}`);

    this.processedCount = 0;
    this.failedCount = 0;
    this.totalExecutionMs = 0;
    this.startedAt = Date.now();
    this.lastHeartbeat = Date.now();
  }

  async executeTask(task, onProgress = null) {
    this.status = 'BUSY';
    this.currentTask = task;
    this.lastHeartbeat = Date.now();
    this.logger.info(`Worker ${this.workerId} started task ${task.id} (${task.title || task.type})`);

    const timer = TimeUtils.startTimer();

    try {
      // Simulate realistic multi-step distributed compute (e.g. data fetch, transform, persist)
      const simulatedSteps = 5;
      for (let step = 1; step <= simulatedSteps; step++) {
        const stepDelay = Math.floor(Math.random() * 200) + 100;
        await TimeUtils.sleep(stepDelay);

        const progress = Math.round((step / simulatedSteps) * 100);
        if (typeof onProgress === 'function') {
          onProgress(progress);
        }
      }

      // 5% simulated random failure rate if not chaos-forced
      if (task.forceFailure || (Math.random() < 0.05 && task.attempts < task.maxRetries)) {
        throw new Error('Simulated compute kernel segmentation / memory fault');
      }

      const durationMs = Math.round(timer() * 100) / 100;
      this.processedCount++;
      this.totalExecutionMs += durationMs;
      this.status = 'IDLE';
      this.currentTask = null;

      this.logger.info(`Worker ${this.workerId} completed task ${task.id} in ${durationMs}ms`);

      return {
        status: TaskStatus.COMPLETED,
        durationMs,
        workerId: this.workerId,
        output: {
          processedRecords: Math.floor(Math.random() * 5000) + 100,
          checksum: Math.random().toString(36).substring(2, 10)
        }
      };
    } catch (err) {
      const durationMs = Math.round(timer() * 100) / 100;
      this.failedCount++;
      this.status = 'IDLE';
      this.currentTask = null;

      this.logger.error(`Worker ${this.workerId} failed task ${task.id}: ${err.message}`);

      throw err;
    }
  }

  getSnapshot() {
    return {
      workerId: this.workerId,
      status: this.status,
      currentTaskId: this.currentTask ? this.currentTask.id : null,
      processedCount: this.processedCount,
      failedCount: this.failedCount,
      avgExecutionMs: this.processedCount > 0 ? Math.round(this.totalExecutionMs / this.processedCount) : 0,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000)
    };
  }
}

module.exports = WorkerNode;
