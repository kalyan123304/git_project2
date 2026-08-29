/**
 * NEXUSDIST Dynamic Worker Pool Manager
 * Manages pool scaling, task dispatching, and worker load balancing
 */

const WorkerNode = require('./worker-node');
const { getLogger } = require('../../../shared/utils/logger');

class WorkerPool {
  constructor(initialSize = 4, maxSize = 16) {
    this.initialSize = initialSize;
    this.maxSize = maxSize;
    this.logger = getLogger('worker-pool');
    this.workers = new Map();

    for (let i = 1; i <= initialSize; i++) {
      this._addWorker(`worker_node_${i}`);
    }
  }

  _addWorker(workerId) {
    const worker = new WorkerNode(workerId);
    this.workers.set(workerId, worker);
    this.logger.debug(`Initialized worker node: ${workerId}`);
    return worker;
  }

  getIdleWorker() {
    for (const worker of this.workers.values()) {
      if (worker.status === 'IDLE') {
        return worker;
      }
    }
    return null;
  }

  scale(targetSize) {
    const size = Math.min(Math.max(1, targetSize), this.maxSize);
    const currentSize = this.workers.size;

    if (size > currentSize) {
      for (let i = currentSize + 1; i <= size; i++) {
        this._addWorker(`worker_node_${i}`);
      }
      this.logger.info(`Scaled worker pool UP from ${currentSize} to ${size}`);
    } else if (size < currentSize) {
      const toRemove = currentSize - size;
      let removed = 0;
      for (const [id, worker] of this.workers.entries()) {
        if (worker.status === 'IDLE' && removed < toRemove) {
          this.workers.delete(id);
          removed++;
        }
      }
      this.logger.info(`Scaled worker pool DOWN to ${this.workers.size} workers`);
    }

    return this.getSnapshot();
  }

  getSnapshot() {
    const list = Array.from(this.workers.values()).map(w => w.getSnapshot());
    const idleCount = list.filter(w => w.status === 'IDLE').length;
    const busyCount = list.filter(w => w.status === 'BUSY').length;

    return {
      totalWorkers: this.workers.size,
      idleWorkers: idleCount,
      busyWorkers: busyCount,
      maxPoolSize: this.maxSize,
      workers: list
    };
  }
}

module.exports = WorkerPool;
