/**
 * NEXUSDIST Raft Consensus - Randomized Election Timer
 */

class ElectionTimer {
  constructor(callback, minTimeoutMs = 150, maxTimeoutMs = 300) {
    this.callback = callback;
    this.minTimeoutMs = minTimeoutMs;
    this.maxTimeoutMs = maxTimeoutMs;
    this.timer = null;
    this.running = false;
  }

  _getRandomTimeout() {
    return Math.floor(Math.random() * (this.maxTimeoutMs - this.minTimeoutMs)) + this.minTimeoutMs;
  }

  start() {
    this.running = true;
    this.reset();
  }

  reset() {
    if (!this.running) return;
    if (this.timer) clearTimeout(this.timer);

    const timeout = this._getRandomTimeout();
    this.timer = setTimeout(() => {
      if (this.running && typeof this.callback === 'function') {
        this.callback();
      }
    }, timeout);

    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

module.exports = ElectionTimer;
