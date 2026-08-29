/**
 * NEXUSDIST - Hayashibara $\Phi$-Accrual Failure Detector
 * Implements the continuous suspicion $\Phi$-Accrual algorithm (Cassandra / Akka model).
 * Computes $\Phi = -\log_{10}(P_{\text{later}}(t - t_{\text{last}}))$ assuming a normal distribution
 * of heartbeat inter-arrival times, adapting dynamically to network jitter without false positives.
 */

'use strict';

class HeartbeatHistory {
  constructor(maxSamples = 100) {
    this.maxSamples = maxSamples;
    this.intervals = [];
    this.lastHeartbeat = null;
  }

  addHeartbeat(timestamp = Date.now()) {
    if (this.lastHeartbeat !== null) {
      const interval = timestamp - this.lastHeartbeat;
      if (this.intervals.length >= this.maxSamples) {
        this.intervals.shift();
      }
      this.intervals.push(interval);
    }
    this.lastHeartbeat = timestamp;
  }

  getMean() {
    if (this.intervals.length === 0) return 1000; // 1s default
    const sum = this.intervals.reduce((a, b) => a + b, 0);
    return sum / this.intervals.length;
  }

  getVariance() {
    if (this.intervals.length < 2) return 0;
    const mean = this.getMean();
    const sumSq = this.intervals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0);
    return sumSq / this.intervals.length;
  }

  getStdDev() {
    return Math.sqrt(this.getVariance()) || 1e-6;
  }
}

class PhiAccrualFailureDetector {
  constructor(options = {}) {
    this.threshold = options.threshold || 8.0; // Suspicion threshold (Phi >= 8 -> Suspect dead)
    this.nodes = new Map(); // nodeId -> HeartbeatHistory
  }

  heartbeat(nodeId, timestamp = Date.now()) {
    if (!this.nodes.has(nodeId)) {
      this.nodes.set(nodeId, new HeartbeatHistory());
    }
    this.nodes.get(nodeId).addHeartbeat(timestamp);
  }

  /**
   * Compute suspicion level Phi at time now
   */
  phi(nodeId, now = Date.now()) {
    const history = this.nodes.get(nodeId);
    if (!history || history.lastHeartbeat === null) return 0;

    const timeSinceLast = now - history.lastHeartbeat;
    const mean = history.getMean();
    const stdDev = history.getStdDev();

    // Standard normal cumulative distribution approximation (Error function)
    const z = (timeSinceLast - mean) / stdDev;
    const pLater = this._approximateErfc(z / Math.SQRT2) / 2;

    if (pLater <= 1e-15) {
      return 15.0; // Extreme suspicion
    }

    const phiValue = -Math.log10(pLater);
    return Math.max(0, Math.round(phiValue * 100) / 100);
  }

  isAvailable(nodeId, now = Date.now()) {
    return this.phi(nodeId, now) < this.threshold;
  }

  _approximateErfc(x) {
    // Chebyshev fitting for complementary error function
    const z = Math.abs(x);
    const t = 1.0 / (1.0 + 0.5 * z);
    const ans = t * Math.exp(-z * z - 1.26551223 +
      t * (1.00002368 +
      t * (0.37409196 +
      t * (0.09678418 +
      t * (-0.18628806 +
      t * (0.27886807 +
      t * (-1.13520398 +
      t * (1.48851587 +
      t * (-0.82215223 +
      t * 0.17087277)))))))));
    return x >= 0 ? ans : 2.0 - ans;
  }

  getSnapshot() {
    const status = {};
    const now = Date.now();
    for (const id of this.nodes.keys()) {
      const phiVal = this.phi(id, now);
      status[id] = {
        phi: phiVal,
        available: phiVal < this.threshold,
        status: phiVal < this.threshold ? 'HEALTHY' : 'SUSPECTED_DEAD'
      };
    }
    return status;
  }
}

module.exports = {
  HeartbeatHistory,
  PhiAccrualFailureDetector
};
