/**
 * NEXUSDIST - High-Precision Latency Percentile Calculator
 * Calculates accurate p50, p75, p90, p95, p99, and p99.9 latency metrics
 * using sorted reservoir sampling and linear interpolation.
 */

'use strict';

class PercentileCalculator {
  constructor(maxSamples = 10000) {
    this.maxSamples = maxSamples;
    this.samples = []; // Array of numbers
  }

  record(latencyMs) {
    if (typeof latencyMs !== 'number' || isNaN(latencyMs)) return;

    if (this.samples.length < this.maxSamples) {
      this.samples.push(latencyMs);
    } else {
      // Reservoir sampling: replace random element with probability (maxSamples / n)
      const randomIdx = Math.floor(Math.random() * (this.samples.length + 1));
      if (randomIdx < this.maxSamples) {
        this.samples[randomIdx] = latencyMs;
      }
    }
  }

  getPercentiles() {
    if (this.samples.length === 0) {
      return { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0, p999: 0, count: 0, min: 0, max: 0, avg: 0 };
    }

    const sorted = [...this.samples].sort((a, b) => a - b);
    const count = sorted.length;

    const getP = (p) => {
      const rank = (p / 100) * (count - 1);
      const lowerIdx = Math.floor(rank);
      const upperIdx = Math.ceil(rank);
      const weight = rank - lowerIdx;

      if (lowerIdx === upperIdx) return sorted[lowerIdx];
      return (sorted[lowerIdx] * (1 - weight)) + (sorted[upperIdx] * weight);
    };

    const sum = sorted.reduce((acc, v) => acc + v, 0);

    return {
      count,
      min: Math.round(sorted[0] * 100) / 100,
      max: Math.round(sorted[count - 1] * 100) / 100,
      avg: Math.round((sum / count) * 100) / 100,
      p50: Math.round(getP(50) * 100) / 100,
      p75: Math.round(getP(75) * 100) / 100,
      p90: Math.round(getP(90) * 100) / 100,
      p95: Math.round(getP(95) * 100) / 100,
      p99: Math.round(getP(99) * 100) / 100,
      p999: Math.round(getP(99.9) * 100) / 100
    };
  }

  clear() {
    this.samples = [];
  }
}

module.exports = PercentileCalculator;
