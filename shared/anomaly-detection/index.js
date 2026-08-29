/**
 * NEXUSDIST - Real-Time Telemetry Anomaly Detection Engine
 * Implements Exponential Weighted Moving Average (EWMA), Welford's Online Variance,
 * Z-Score Outlier Detection, Holt-Winters Double Smoothing, and Sudden Spike Classifiers.
 */

'use strict';

class WelfordAccumulator {
  constructor() {
    this.count = 0;
    this.mean = 0;
    this.m2 = 0;
  }

  update(value) {
    this.count += 1;
    const delta = value - this.mean;
    this.mean += delta / this.count;
    const delta2 = value - this.mean;
    this.m2 += delta * delta2;
  }

  getVariance() {
    return this.count > 1 ? this.m2 / (this.count - 1) : 0;
  }

  getStandardDeviation() {
    return Math.sqrt(this.getVariance());
  }
}

class EWMA {
  constructor(alpha = 0.2) {
    this.alpha = alpha; // Weight of newest observation
    this.value = null;
  }

  update(nextVal) {
    if (this.value === null) {
      this.value = nextVal;
    } else {
      this.value = this.alpha * nextVal + (1 - this.alpha) * this.value;
    }
    return this.value;
  }

  get() {
    return this.value;
  }
}

class HoltWintersDoubleSmoothing {
  constructor(alpha = 0.3, beta = 0.1) {
    this.alpha = alpha; // Level smoothing
    this.beta = beta;   // Trend smoothing
    this.level = null;
    this.trend = null;
  }

  update(value) {
    if (this.level === null) {
      this.level = value;
      this.trend = 0;
      return { level: this.level, trend: this.trend, forecast: this.level };
    }

    const prevLevel = this.level;
    const prevTrend = this.trend;

    this.level = this.alpha * value + (1 - this.alpha) * (prevLevel + prevTrend);
    this.trend = this.beta * (this.level - prevLevel) + (1 - this.beta) * prevTrend;

    const forecast = this.level + this.trend;
    return { level: this.level, trend: this.trend, forecast };
  }

  predict(stepsAhead = 1) {
    if (this.level === null) return 0;
    return this.level + stepsAhead * this.trend;
  }
}

class AnomalyDetector {
  constructor(options = {}) {
    this.zThreshold = options.zThreshold || 3.0; // Standard deviations threshold
    this.minSamples = options.minSamples || 15;
    this.metrics = new Map(); // metricKey -> { accumulator, ewma, hw, history }
  }

  _getOrCreateMetric(metricKey) {
    if (!this.metrics.has(metricKey)) {
      this.metrics.set(metricKey, {
        accumulator: new WelfordAccumulator(),
        ewma: new EWMA(0.25),
        hw: new HoltWintersDoubleSmoothing(0.3, 0.1),
        history: [],
        anomaliesCount: 0
      });
    }
    return this.metrics.get(metricKey);
  }

  evaluate(metricKey, value, timestamp = Date.now()) {
    const record = this._getOrCreateMetric(metricKey);
    const mean = record.accumulator.mean;
    const stdDev = record.accumulator.getStandardDeviation();
    const smoothed = record.ewma.update(value);
    const forecast = record.hw.update(value).forecast;

    let isAnomaly = false;
    let anomalyScore = 0;
    let reason = null;

    if (record.accumulator.count >= this.minSamples && stdDev > 0) {
      const zScore = Math.abs((value - mean) / stdDev);
      anomalyScore = Number(zScore.toFixed(2));

      if (zScore >= this.zThreshold) {
        isAnomaly = true;
        reason = `Value ${value} exceeded Z-score threshold (${zScore.toFixed(2)} > ${this.zThreshold})`;
        record.anomaliesCount += 1;
      }
    }

    record.accumulator.update(value);
    record.history.push({ timestamp, value, mean, stdDev, isAnomaly });
    if (record.history.length > 500) {
      record.history.shift();
    }

    return {
      metricKey,
      value,
      timestamp,
      isAnomaly,
      anomalyScore,
      mean: Number(mean.toFixed(2)),
      stdDev: Number(stdDev.toFixed(2)),
      smoothedValue: Number(smoothed.toFixed(2)),
      forecastValue: Number(forecast.toFixed(2)),
      reason
    };
  }

  getMetricSummary(metricKey) {
    const record = this.metrics.get(metricKey);
    if (!record) return null;

    return {
      metricKey,
      sampleCount: record.accumulator.count,
      mean: Number(record.accumulator.mean.toFixed(2)),
      stdDev: Number(record.accumulator.getStandardDeviation().toFixed(2)),
      anomaliesDetected: record.anomaliesCount,
      lastEwma: Number(record.ewma.get()?.toFixed(2) || 0)
    };
  }

  getAllSummaries() {
    const summaries = {};
    for (const key of this.metrics.keys()) {
      summaries[key] = this.getMetricSummary(key);
    }
    return summaries;
  }
}

module.exports = {
  WelfordAccumulator,
  EWMA,
  HoltWintersDoubleSmoothing,
  AnomalyDetector
};
