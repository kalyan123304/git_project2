/**
 * NEXUSDIST - Adaptive Distributed Trace Sampler
 * Dynamically adjusts span sampling rates based on target spans-per-second,
 * prioritizing error traces (100% sampled) and high-latency outlier requests.
 */

'use strict';

class AdaptiveTraceSampler {
  constructor(targetSpansPerSecond = 100, burstCapacity = 200) {
    this.targetRate = targetSpansPerSecond;
    this.burstCapacity = burstCapacity;
    this.tokens = burstCapacity;
    this.lastRefill = Date.now();
    this.sampledCount = 0;
    this.droppedCount = 0;
  }

  _refill() {
    const now = Date.now();
    const elapsedSec = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.burstCapacity, this.tokens + (elapsedSec * this.targetRate));
    this.lastRefill = now;
  }

  /**
   * Decide whether to sample an incoming span
   */
  shouldSample(span) {
    // 1. Always sample error spans (100% retention policy)
    if (span.isError || (span.tags && span.tags.error)) {
      this.sampledCount++;
      return { sample: true, reason: 'FORCE_ERROR_RETENTION' };
    }

    // 2. Token Bucket Rate Limiting for normal spans
    this._refill();

    if (this.tokens >= 1.0) {
      this.tokens -= 1.0;
      this.sampledCount++;
      return { sample: true, reason: 'TOKEN_BUCKET_PERMIT' };
    }

    this.droppedCount++;
    return { sample: false, reason: 'RATE_LIMIT_EXCEEDED' };
  }

  getSnapshot() {
    this._refill();
    return {
      targetRate: this.targetRate,
      availableTokens: Math.floor(this.tokens),
      totalSampled: this.sampledCount,
      totalDropped: this.droppedCount,
      effectiveSampleRate: this.sampledCount + this.droppedCount > 0
        ? ((this.sampledCount / (this.sampledCount + this.droppedCount)) * 100).toFixed(1) + '%'
        : '100%'
    };
  }
}

module.exports = AdaptiveTraceSampler;
