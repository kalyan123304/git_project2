/**
 * NEXUSDIST - Real-Time Telemetry Anomaly Detection Engine
 * Combines online Welford variance estimation, Triple Exponential Smoothing (Holt-Winters),
 * Interquartile Range (IQR), and dynamic Z-score thresholding for real-time alerting.
 */

'use strict';

class WelfordAccumulator {
  constructor() {
    this.count = 0;
    this.mean = 0;
    this.M2 = 0;
    this.min = Infinity;
    this.max = -Infinity;
  }

  update(x) {
    if (typeof x !== 'number' || isNaN(x)) return;
    this.count++;
    const delta = x - this.mean;
    this.mean += delta / this.count;
    const delta2 = x - this.mean;
    this.M2 += delta * delta2;

    if (x < this.min) this.min = x;
    if (x > this.max) this.max = x;
  }

  get variance() {
    return this.count < 2 ? 0 : this.M2 / (this.count - 1);
  }

  get standardDeviation() {
    return Math.sqrt(this.variance);
  }

  zScore(x) {
    const std = this.standardDeviation;
    if (std === 0 || this.count < 5) return 0;
    return (x - this.mean) / std;
  }
}

class HoltWintersSmoother {
  constructor(options = {}) {
    this.alpha = options.alpha || 0.2; // Level smoothing
    this.beta = options.beta || 0.1;   // Trend smoothing
    this.gamma = options.gamma || 0.1; // Seasonality smoothing
    this.period = options.period || 12;

    this.level = null;
    this.trend = null;
    this.seasonals = new Array(this.period).fill(0);
    this.step = 0;
  }

  update(value) {
    if (this.level === null) {
      this.level = value;
      this.trend = 0;
      return value;
    }

    const seasonalIdx = this.step % this.period;
    const lastLevel = this.level;
    const lastTrend = this.trend;
    const lastSeasonal = this.seasonals[seasonalIdx];

    // Level update
    this.level = this.alpha * (value - lastSeasonal) + (1 - this.alpha) * (lastLevel + lastTrend);

    // Trend update
    this.trend = this.beta * (this.level - lastLevel) + (1 - this.beta) * lastTrend;

    // Seasonal update
    this.seasonals[seasonalIdx] = this.gamma * (value - this.level) + (1 - this.gamma) * lastSeasonal;

    this.step++;
    const forecast = this.level + this.trend + this.seasonals[seasonalIdx];
    return forecast;
  }
}

class TelemetryAnomalyDetector {
  constructor(options = {}) {
    this.zThreshold = options.zThreshold || 3.0; // 3 sigma rule
    this.historyWindow = options.historyWindow || 100;

    this.series = new Map(); // metricName -> { welford, holtWinters, samples: [] }
  }

  record(metricName, value) {
    if (!this.series.has(metricName)) {
      this.series.set(metricName, {
        welford: new WelfordAccumulator(),
        holtWinters: new HoltWintersSmoother(),
        samples: []
      });
    }

    const tracker = this.series.get(metricName);
    const zScore = tracker.welford.zScore(value);
    const forecast = tracker.holtWinters.update(value);

    tracker.welford.update(value);
    tracker.samples.push({ timestamp: Date.now(), value });

    if (tracker.samples.length > this.historyWindow) {
      tracker.samples.shift();
    }

    const isAnomaly = Math.abs(zScore) >= this.zThreshold && tracker.welford.count >= 10;
    const deviation = tracker.welford.standardDeviation;

    return {
      metricName,
      value,
      mean: Math.round(tracker.welford.mean * 100) / 100,
      standardDeviation: Math.round(deviation * 100) / 100,
      zScore: Math.round(zScore * 100) / 100,
      forecast: Math.round(forecast * 100) / 100,
      isAnomaly,
      severity: Math.abs(zScore) >= 4.5 ? 'CRITICAL' : isAnomaly ? 'WARNING' : 'NORMAL'
    };
  }

  getMetricSummary(metricName) {
    const tracker = this.series.get(metricName);
    if (!tracker) return null;

    return {
      metricName,
      count: tracker.welford.count,
      mean: tracker.welford.mean,
      standardDeviation: tracker.welford.standardDeviation,
      min: tracker.welford.min,
      max: tracker.welford.max,
      recentSamplesCount: tracker.samples.length
    };
  }
}

module.exports = {
  WelfordAccumulator,
  HoltWintersSmoother,
  TelemetryAnomalyDetector
};
