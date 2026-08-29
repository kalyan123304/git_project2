/**
 * NEXUSDIST Sliding Window Log Rate Limiter
 * Provides strict timestamp log counting within rolling millisecond windows
 */

class SlidingWindowLogRateLimiter {
  constructor(options = {}) {
    this.windowMs = options.windowMs || 60000; // 1 minute default
    this.maxRequests = options.maxRequests || 200;
    this.logs = new Map(); // key -> Array of timestamps (ms)
  }

  consume(key, weight = 1) {
    const now = Date.now();
    const cutoff = now - this.windowMs;

    let timestamps = this.logs.get(key);
    if (!timestamps) {
      timestamps = [];
      this.logs.set(key, timestamps);
    }

    // Filter out expired timestamps
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }

    if (timestamps.length + weight <= this.maxRequests) {
      for (let i = 0; i < weight; i++) {
        timestamps.push(now);
      }
      return {
        allowed: true,
        remaining: this.maxRequests - timestamps.length,
        totalInWindow: timestamps.length,
        limit: this.maxRequests,
        windowMs: this.windowMs,
        retryAfterMs: 0
      };
    }

    const oldestTimestamp = timestamps[0];
    const retryAfterMs = Math.max(0, (oldestTimestamp + this.windowMs) - now);

    return {
      allowed: false,
      remaining: 0,
      totalInWindow: timestamps.length,
      limit: this.maxRequests,
      windowMs: this.windowMs,
      retryAfterMs
    };
  }

  reset(key) {
    if (key) this.logs.delete(key);
    else this.logs.clear();
  }
}

module.exports = SlidingWindowLogRateLimiter;
