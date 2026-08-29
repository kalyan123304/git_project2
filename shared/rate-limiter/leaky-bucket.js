/**
 * NEXUSDIST Leaky Bucket Rate Limiter
 * Enforces smooth constant output traffic flow by dripping requests at fixed intervals
 */

class LeakyBucketRateLimiter {
  constructor(options = {}) {
    this.capacity = options.capacity || 50;     // Max queue capacity
    this.leakRatePerSecond = options.leakRate || 10; // Requests leaked per second
    this.buckets = new Map();                   // key -> { water, lastLeak }
  }

  _getBucket(key) {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      bucket = { water: 0, lastLeak: now };
      this.buckets.set(key, bucket);
      return bucket;
    }

    const elapsedSeconds = (now - bucket.lastLeak) / 1000;
    const leaked = elapsedSeconds * this.leakRatePerSecond;
    bucket.water = Math.max(0, bucket.water - leaked);
    bucket.lastLeak = now;

    return bucket;
  }

  consume(key, amount = 1) {
    const bucket = this._getBucket(key);

    if (bucket.water + amount <= this.capacity) {
      bucket.water += amount;
      return {
        allowed: true,
        currentQueue: Math.round(bucket.water * 10) / 10,
        capacity: this.capacity,
        retryAfterMs: 0
      };
    }

    const overflow = (bucket.water + amount) - this.capacity;
    const retryAfterMs = Math.ceil((overflow / this.leakRatePerSecond) * 1000);

    return {
      allowed: false,
      currentQueue: Math.round(bucket.water * 10) / 10,
      capacity: this.capacity,
      retryAfterMs
    };
  }

  reset(key) {
    if (key) this.buckets.delete(key);
    else this.buckets.clear();
  }
}

module.exports = LeakyBucketRateLimiter;
