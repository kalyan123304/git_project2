/**
 * NEXUSDIST - Hierarchical Timing Wheel
 * O(1) insertion, deletion, and advancement for millions of delayed events,
 * retries, lease expiration timers, and scheduled tasks.
 */

'use strict';

class TimerTask {
  constructor(delayMs, callback, taskData = {}) {
    this.delayMs = delayMs;
    this.expiration = Date.now() + delayMs;
    this.callback = callback;
    this.taskData = taskData;
    this.cancelled = false;
    this.next = null;
    this.prev = null;
    this.bucket = null;
  }

  cancel() {
    this.cancelled = true;
    if (this.bucket) {
      this.bucket.remove(this);
    }
  }
}

class TimerBucket {
  constructor() {
    this.head = null;
    this.tail = null;
    this.expiration = -1;
    this.size = 0;
  }

  setExpiration(expiration) {
    this.expiration = expiration;
  }

  add(task) {
    task.bucket = this;
    if (!this.head) {
      this.head = task;
      this.tail = task;
    } else {
      this.tail.next = task;
      task.prev = this.tail;
      this.tail = task;
    }
    this.size++;
  }

  remove(task) {
    if (task.bucket !== this) return;

    if (task.prev) task.prev.next = task.next;
    if (task.next) task.next.prev = task.prev;
    if (task === this.head) this.head = task.next;
    if (task === this.tail) this.tail = task.prev;

    task.bucket = null;
    task.next = null;
    task.prev = null;
    this.size--;
  }

  flush(reinsertCallback) {
    let current = this.head;
    this.head = null;
    this.tail = null;
    this.size = 0;
    this.expiration = -1;

    while (current) {
      const next = current.next;
      current.next = null;
      current.prev = null;
      current.bucket = null;

      if (!current.cancelled) {
        reinsertCallback(current);
      }
      current = next;
    }
  }
}

class TimingWheel {
  constructor(tickMs = 10, wheelSize = 60, startMs = Date.now()) {
    this.tickMs = tickMs;
    this.wheelSize = wheelSize;
    this.interval = tickMs * wheelSize;
    this.currentTime = startMs - (startMs % tickMs);

    this.buckets = new Array(wheelSize);
    for (let i = 0; i < wheelSize; i++) {
      this.buckets[i] = new TimerBucket();
    }

    this.overflowWheel = null;
    this.taskCount = 0;
  }

  _getOverflowWheel() {
    if (!this.overflowWheel) {
      this.overflowWheel = new TimingWheel(this.interval, this.wheelSize, this.currentTime);
    }
    return this.overflowWheel;
  }

  add(task) {
    if (task.cancelled) return false;

    if (task.expiration < this.currentTime + this.tickMs) {
      // Immediate execution
      setImmediate(async () => {
        if (!task.cancelled && typeof task.callback === 'function') {
          try {
            await task.callback(task.taskData);
          } catch (e) {}
        }
      });
      return true;
    } else if (task.expiration < this.currentTime + this.interval) {
      // Fits in current wheel
      const virtualId = Math.floor(task.expiration / this.tickMs);
      const bucketIdx = virtualId % this.wheelSize;
      const bucket = this.buckets[bucketIdx];

      bucket.add(task);
      bucket.setExpiration(virtualId * this.tickMs);
      this.taskCount++;
      return true;
    } else {
      // Delegate to higher-order overflow wheel
      const overflow = this._getOverflowWheel();
      return overflow.add(task);
    }
  }

  advanceClock(timestamp) {
    if (timestamp >= this.currentTime + this.tickMs) {
      this.currentTime = timestamp - (timestamp % this.tickMs);

      // Cascade advance
      if (this.overflowWheel) {
        this.overflowWheel.advanceClock(timestamp);
      }
    }
  }

  poll(now = Date.now()) {
    const expiredTasks = [];
    const virtualId = Math.floor(now / this.tickMs);
    const bucketIdx = virtualId % this.wheelSize;
    const bucket = this.buckets[bucketIdx];

    if (bucket && bucket.expiration <= now && bucket.expiration !== -1) {
      bucket.flush((task) => {
        if (task.expiration <= now) {
          expiredTasks.push(task);
        } else {
          this.add(task);
        }
      });
    }

    this.advanceClock(now);

    // Execute expired tasks
    for (const t of expiredTasks) {
      if (!t.cancelled && typeof t.callback === 'function') {
        try {
          t.callback(t.taskData);
        } catch (e) {}
      }
    }

    return expiredTasks.length;
  }

  schedule(delayMs, callback, taskData = {}) {
    const task = new TimerTask(delayMs, callback, taskData);
    this.add(task);
    return task;
  }
}

module.exports = {
  TimerTask,
  TimerBucket,
  TimingWheel
};
