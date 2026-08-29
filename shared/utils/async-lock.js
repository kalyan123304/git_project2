/**
 * NEXUSDIST Asynchronous Concurrency Utilities
 * In-memory Mutex, Read-Write Lock, Semaphore, and Barrier for distributed concurrency management
 */

class AsyncLock {
  constructor() {
    this._locked = false;
    this._waitingQueue = [];
  }

  async acquire(timeoutMs = 10000) {
    if (!this._locked) {
      this._locked = true;
      return () => this.release();
    }

    return new Promise((resolve, reject) => {
      let timeoutId = null;

      const waiter = {
        resolve: () => {
          if (timeoutId) clearTimeout(timeoutId);
          this._locked = true;
          resolve(() => this.release());
        },
        reject
      };

      if (timeoutMs > 0) {
        timeoutId = setTimeout(() => {
          const index = this._waitingQueue.indexOf(waiter);
          if (index !== -1) {
            this._waitingQueue.splice(index, 1);
            reject(new Error(`AsyncLock acquire timed out after ${timeoutMs}ms`));
          }
        }, timeoutMs);
      }

      this._waitingQueue.push(waiter);
    });
  }

  release() {
    if (this._waitingQueue.length > 0) {
      const next = this._waitingQueue.shift();
      next.resolve();
    } else {
      this._locked = false;
    }
  }

  isLocked() {
    return this._locked;
  }

  get queueLength() {
    return this._waitingQueue.length;
  }
}

class Semaphore {
  constructor(maxConcurrency = 1) {
    this.maxConcurrency = maxConcurrency;
    this.currentConcurrency = 0;
    this._queue = [];
  }

  async acquire() {
    if (this.currentConcurrency < this.maxConcurrency) {
      this.currentConcurrency++;
      return () => this.release();
    }

    return new Promise((resolve) => {
      this._queue.push(() => {
        this.currentConcurrency++;
        resolve(() => this.release());
      });
    });
  }

  release() {
    this.currentConcurrency = Math.max(0, this.currentConcurrency - 1);
    if (this._queue.length > 0 && this.currentConcurrency < this.maxConcurrency) {
      const next = this._queue.shift();
      next();
    }
  }

  get activeCount() {
    return this.currentConcurrency;
  }

  get pendingCount() {
    return this._queue.length;
  }
}

class ReadWriteLock {
  constructor() {
    this.readers = 0;
    this.writer = false;
    this.readWaiters = [];
    this.writeWaiters = [];
  }

  async acquireRead() {
    if (!this.writer && this.writeWaiters.length === 0) {
      this.readers++;
      return () => this.releaseRead();
    }

    return new Promise((resolve) => {
      this.readWaiters.push(() => {
        this.readers++;
        resolve(() => this.releaseRead());
      });
    });
  }

  releaseRead() {
    this.readers = Math.max(0, this.readers - 1);
    if (this.readers === 0 && this.writeWaiters.length > 0) {
      const nextWriter = this.writeWaiters.shift();
      this.writer = true;
      nextWriter();
    }
  }

  async acquireWrite() {
    if (!this.writer && this.readers === 0) {
      this.writer = true;
      return () => this.releaseWrite();
    }

    return new Promise((resolve) => {
      this.writeWaiters.push(() => {
        this.writer = true;
        resolve(() => this.releaseWrite());
      });
    });
  }

  releaseWrite() {
    this.writer = false;
    if (this.readWaiters.length > 0) {
      while (this.readWaiters.length > 0) {
        const nextReader = this.readWaiters.shift();
        nextReader();
      }
    } else if (this.writeWaiters.length > 0) {
      const nextWriter = this.writeWaiters.shift();
      this.writer = true;
      nextWriter();
    }
  }
}

module.exports = {
  AsyncLock,
  Semaphore,
  ReadWriteLock
};
