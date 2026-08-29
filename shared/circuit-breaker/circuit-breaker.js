/**
 * NEXUSDIST High-Resilience Circuit Breaker
 * Implements sliding window failure tracking, state transitions (CLOSED, OPEN, HALF_OPEN),
 * probe trials, and automatic recovery with fallback invocation.
 */

const { CircuitBreakerState } = require('../constants/service-status');
const { CircuitBreakerOpenError } = require('../constants/errors');
const { getLogger } = require('../utils/logger');
const TimeUtils = require('../utils/time');

class CircuitBreaker {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.logger = getLogger(`circuit-breaker:${serviceName}`);

    // Configuration
    this.failureThreshold = options.failureThreshold || 5;          // Consecutive errors or error count
    this.failureRateThreshold = options.failureRateThreshold || 50;  // 50% error rate
    this.minRequestsInWindow = options.minRequestsInWindow || 5;     // Min requests before computing rate
    this.resetTimeoutMs = options.resetTimeoutMs || 10000;           // 10s before attempting HALF_OPEN
    this.halfOpenProbesRequired = options.halfOpenProbesRequired || 3; // 3 consecutive successes to CLOSE
    this.windowMs = options.windowMs || 15000;                       // 15s sliding window
    this.fallback = options.fallback || null;

    // State
    this.state = CircuitBreakerState.CLOSED;
    this.lastStateChange = Date.now();
    this.nextAttempt = Date.now();
    this.halfOpenSuccessCount = 0;

    // Sliding window request tracking
    this.buckets = [];
    this.bucketIntervalMs = 1000; // 1s per bucket

    // Lifetime metrics
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      rejectedRequests: 0,
      fallbackCalls: 0,
      trippedCount: 0,
      lastTripTime: null,
      lastRecoveryTime: null
    };

    this.listeners = [];
  }

  onStateChange(fn) {
    if (typeof fn === 'function') this.listeners.push(fn);
  }

  _notifyStateChange(fromState, toState, reason) {
    this.logger.warn(`Circuit Breaker for '${this.serviceName}' transitioned: ${fromState} -> ${toState} (${reason})`);
    const event = {
      service: this.serviceName,
      fromState,
      toState,
      reason,
      timestamp: new Date().toISOString()
    };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        this.logger.error(`Error in state change listener: ${err.message}`);
      }
    }
  }

  _cleanupBuckets() {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    this.buckets = this.buckets.filter(b => b.timestamp > cutoff);
  }

  _getCurrentBucket() {
    this._cleanupBuckets();
    const now = Date.now();
    const bucketStart = Math.floor(now / this.bucketIntervalMs) * this.bucketIntervalMs;

    let bucket = this.buckets.find(b => b.timestamp === bucketStart);
    if (!bucket) {
      bucket = { timestamp: bucketStart, successes: 0, failures: 0, latencies: [] };
      this.buckets.push(bucket);
    }
    return bucket;
  }

  _getSlidingStats() {
    this._cleanupBuckets();
    let successes = 0;
    let failures = 0;
    let totalLatency = 0;
    let latencyCount = 0;

    for (const b of this.buckets) {
      successes += b.successes;
      failures += b.failures;
      for (const lat of b.latencies) {
        totalLatency += lat;
        latencyCount++;
      }
    }

    const total = successes + failures;
    const errorRate = total > 0 ? (failures / total) * 100 : 0;
    const avgLatency = latencyCount > 0 ? totalLatency / latencyCount : 0;

    return { total, successes, failures, errorRate, avgLatency };
  }

  /**
   * Evaluates if state should transition from OPEN to HALF_OPEN
   */
  _checkStateTransition() {
    const now = Date.now();
    if (this.state === CircuitBreakerState.OPEN && now >= this.nextAttempt) {
      const prevState = this.state;
      this.state = CircuitBreakerState.HALF_OPEN;
      this.lastStateChange = now;
      this.halfOpenSuccessCount = 0;
      this._notifyStateChange(prevState, this.state, 'Reset timeout expired, probing backend health');
    }
  }

  /**
   * Execute protected action
   */
  async execute(action, fallbackOverride = null) {
    this._checkStateTransition();
    this.metrics.totalRequests++;

    if (this.state === CircuitBreakerState.OPEN) {
      this.metrics.rejectedRequests++;
      const fb = fallbackOverride || this.fallback;
      if (typeof fb === 'function') {
        this.metrics.fallbackCalls++;
        this.logger.info(`Circuit OPEN for '${this.serviceName}', invoking fallback`);
        return await fb(new CircuitBreakerOpenError(this.serviceName));
      }
      throw new CircuitBreakerOpenError(this.serviceName);
    }

    const timer = TimeUtils.startTimer();
    try {
      const result = await action();
      const duration = timer();
      this._recordSuccess(duration);
      return result;
    } catch (err) {
      const duration = timer();
      this._recordFailure(err, duration);

      const fb = fallbackOverride || this.fallback;
      if (typeof fb === 'function') {
        this.metrics.fallbackCalls++;
        this.logger.info(`Action failed for '${this.serviceName}', executing fallback`);
        return await fb(err);
      }
      throw err;
    }
  }

  _recordSuccess(duration) {
    this.metrics.successfulRequests++;
    const bucket = this._getCurrentBucket();
    bucket.successes++;
    bucket.latencies.push(duration);

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.halfOpenSuccessCount++;
      if (this.halfOpenSuccessCount >= this.halfOpenProbesRequired) {
        const prevState = this.state;
        this.state = CircuitBreakerState.CLOSED;
        this.lastStateChange = Date.now();
        this.metrics.lastRecoveryTime = new Date().toISOString();
        this.halfOpenSuccessCount = 0;
        this._notifyStateChange(prevState, this.state, `Successfully passed ${this.halfOpenProbesRequired} probe requests`);
      }
    }
  }

  _recordFailure(err, duration) {
    this.metrics.failedRequests++;
    const bucket = this._getCurrentBucket();
    bucket.failures++;
    bucket.latencies.push(duration);

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      // Any failure during HALF_OPEN trips immediately back to OPEN
      this._trip(`Probe request failed during HALF_OPEN: ${err.message}`);
      return;
    }

    if (this.state === CircuitBreakerState.CLOSED) {
      const stats = this._getSlidingStats();
      if (stats.total >= this.minRequestsInWindow) {
        if (stats.errorRate >= this.failureRateThreshold || stats.failures >= this.failureThreshold) {
          this._trip(`Failure threshold exceeded (Error rate: ${stats.errorRate.toFixed(1)}%, Failures: ${stats.failures})`);
        }
      } else if (stats.failures >= this.failureThreshold) {
        this._trip(`Consecutive failure limit reached (${stats.failures} errors)`);
      }
    }
  }

  _trip(reason) {
    const prevState = this.state;
    this.state = CircuitBreakerState.OPEN;
    this.lastStateChange = Date.now();
    this.nextAttempt = Date.now() + this.resetTimeoutMs;
    this.metrics.trippedCount++;
    this.metrics.lastTripTime = new Date().toISOString();
    this._notifyStateChange(prevState, this.state, reason);
  }

  /**
   * Manually trip the circuit breaker (e.g. for chaos testing)
   */
  trip(reason = 'Manual trip') {
    this._trip(reason);
  }

  /**
   * Manually reset the circuit breaker
   */
  reset() {
    const prevState = this.state;
    this.state = CircuitBreakerState.CLOSED;
    this.lastStateChange = Date.now();
    this.halfOpenSuccessCount = 0;
    this.buckets = [];
    this._notifyStateChange(prevState, this.state, 'Manual reset');
  }

  getSnapshot() {
    this._checkStateTransition();
    const stats = this._getSlidingStats();
    return {
      service: this.serviceName,
      state: this.state,
      lastStateChange: new Date(this.lastStateChange).toISOString(),
      nextAttempt: this.state === CircuitBreakerState.OPEN ? new Date(this.nextAttempt).toISOString() : null,
      halfOpenSuccessCount: this.halfOpenSuccessCount,
      halfOpenProbesRequired: this.halfOpenProbesRequired,
      slidingWindow: {
        windowMs: this.windowMs,
        totalRequests: stats.total,
        successes: stats.successes,
        failures: stats.failures,
        errorRatePercent: Math.round(stats.errorRate * 10) / 10,
        avgLatencyMs: Math.round(stats.avgLatency * 100) / 100
      },
      metrics: { ...this.metrics }
    };
  }
}

module.exports = CircuitBreaker;
