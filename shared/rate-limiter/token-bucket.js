/**
 * NEXUSDIST Token Bucket Rate Limiter
 * Provides burst-tolerant rate limiting with continuous linear replenishment
 */

class TokenBucketRateLimiter {
  constructor(options = {}) {
    this.capacity = options.capacity || 100;           // Max burst capacity
    this.refillRate = options.refillRate || 20;        // Tokens added per second
    this.buckets = new Map();                          // key -> { tokens, lastRefill }
    this.cleanupIntervalMs = options.cleanupIntervalMs || 60000;

    // Periodic cleanup of idle client buckets
    this.cleanupTimer = setInterval(() => this._cleanupIdleBuckets(), this.cleanupIntervalMs);
    if (this.cleanupTimer.unref) this.cleanupTimer.unref();
  }

  _getBucket(key) {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      bucket = { tokens: this.capacity, lastRefill: now };
      this.buckets.set(key, bucket);
      return bucket;
    }

    // Refill tokens based on elapsed time
    const elapsedSeconds = (now - bucket.lastRefill) / 1000;
    const tokensToAdd = elapsedSeconds * this.refillRate;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;

    return bucket;
  }

  consume(key, tokens = 1) {
    const bucket = this._getBucket(key);

    if (bucket.tokens >= tokens) {
      bucket.tokens -= tokens;
      return {
        allowed: true,
        remaining: Math.floor(bucket.tokens),
        capacity: this.capacity,
        retryAfterMs: 0
      };
    }

    const deficit = tokens - bucket.tokens;
    const retryAfterMs = Math.ceil((deficit / this.refillRate) * 1000);

    return {
      allowed: false,
      remaining: 0,
      capacity: this.capacity,
      retryAfterMs
    };
  }

  _cleanupIdleBuckets() {
    const now = Date.now();
    const maxIdleMs = 5 * 60 * 1000; // 5 minutes idle
    for (const [key, bucket] of this.buckets.entries()) {
      if (now - bucket.lastRefill > maxIdleMs && bucket.tokens >= this.capacity) {
        this.buckets.delete(key);
      }
    }
  }

  reset(key) {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }

  stop() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }
}

module.exports = TokenBucketRateLimiter;
