/**
 * NEXUSDIST - Gradient-Based Adaptive Concurrency Limiter
 * Implements Netflix/TCP Vegas-style adaptive concurrency control.
 * Automatically adjusts the maximum in-flight request limit by calculating
 * the gradient between observed round-trip time (RTT) and baseline minimum RTT.
 */

'use strict';

class GradientConcurrencyLimiter {
  constructor(options = {}) {
    this.minLimit = options.minLimit || 5;
    this.maxLimit = options.maxLimit || 1000;
    this.initialLimit = options.initialLimit || 20;
    this.smoothing = options.smoothing || 0.2;
    this.tolerance = options.tolerance || 1.5; // Backoff threshold

    this.currentLimit = this.initialLimit;
    this.inFlight = 0;
    this.minRTT = Infinity;
    this.sampleRTTs = [];
  }

  acquire() {
    if (this.inFlight >= Math.floor(this.currentLimit)) {
      return { acquired: false, limit: this.currentLimit, inFlight: this.inFlight };
    }
    this.inFlight++;
    const startTime = Date.now();

    return {
      acquired: true,
      limit: this.currentLimit,
      inFlight: this.inFlight,
      release: (success = true) => {
        const rtt = Math.max(1, Date.now() - startTime);
        this.inFlight = Math.max(0, this.inFlight - 1);
        this._updateLimit(rtt, success);
      }
    };
  }

  _updateLimit(observedRTT, success) {
    if (!success) {
      // Immediate multiplicative backoff on hard failure
      this.currentLimit = Math.max(this.minLimit, this.currentLimit * 0.85);
      return;
    }

    if (observedRTT < this.minRTT) {
      this.minRTT = observedRTT;
    }

    this.sampleRTTs.push(observedRTT);
    if (this.sampleRTTs.length >= 10) {
      // Calculate median sample RTT
      this.sampleRTTs.sort((a, b) => a - b);
      const medianRTT = this.sampleRTTs[Math.floor(this.sampleRTTs.length / 2)];
      this.sampleRTTs = [];

      // Calculate gradient: minRTT / observedRTT
      const gradient = Math.max(0.5, Math.min(1.0, (this.minRTT / medianRTT) * this.tolerance));
      let newLimit;

      if (gradient >= 1.0) {
        // Uncongested: Additive increase
        newLimit = this.currentLimit + gradient;
      } else {
        // Congested: Multiplicative decrease
        newLimit = this.currentLimit * gradient;
      }

      // Smooth transition
      this.currentLimit = Math.max(
        this.minLimit,
        Math.min(this.maxLimit, (this.currentLimit * (1 - this.smoothing)) + (newLimit * this.smoothing))
      );
    }
  }

  getSnapshot() {
    return {
      currentLimit: Math.round(this.currentLimit * 10) / 10,
      inFlight: this.inFlight,
      minRTT: this.minRTT === Infinity ? null : this.minRTT,
      minLimit: this.minLimit,
      maxLimit: this.maxLimit
    };
  }
}

module.exports = GradientConcurrencyLimiter;
