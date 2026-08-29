/**
 * NEXUSDIST High-Precision Statistical & Mathematical Utilities
 * Computes percentiles (p50, p90, p95, p99), standard deviation, exponential moving average (EMA),
 * rate calculation, and bucket distributions.
 */

class MathUtils {
  /**
   * Calculates percentile value from an array of numbers using nearest rank / linear interpolation
   */
  static percentile(values, p) {
    if (!values || values.length === 0) return 0;
    if (values.length === 1) return values[0];
    if (p <= 0) return Math.min(...values);
    if (p >= 100) return Math.max(...values);

    const sorted = [...values].sort((a, b) => a - b);
    const index = (p / 100) * (sorted.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    const weight = index - lower;

    if (lower === upper) {
      return sorted[lower];
    }
    return sorted[lower] * (1 - weight) + sorted[upper] * weight;
  }

  /**
   * Computes p50, p90, p95, p99 latency summary
   */
  static latencySummary(latencies = []) {
    if (!latencies || latencies.length === 0) {
      return { min: 0, max: 0, mean: 0, p50: 0, p90: 0, p95: 0, p99: 0, count: 0 };
    }

    const count = latencies.length;
    const sum = latencies.reduce((acc, v) => acc + v, 0);
    const mean = sum / count;
    const sorted = [...latencies].sort((a, b) => a - b);

    return {
      count,
      min: sorted[0],
      max: sorted[count - 1],
      mean: Math.round(mean * 100) / 100,
      p50: Math.round(this.percentile(sorted, 50) * 100) / 100,
      p90: Math.round(this.percentile(sorted, 90) * 100) / 100,
      p95: Math.round(this.percentile(sorted, 95) * 100) / 100,
      p99: Math.round(this.percentile(sorted, 99) * 100) / 100
    };
  }

  /**
   * Computes standard deviation
   */
  static standardDeviation(values = []) {
    if (!values || values.length <= 1) return 0;
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / (values.length - 1);
    return Math.sqrt(variance);
  }

  /**
   * Exponential Moving Average (EMA)
   */
  static exponentialMovingAverage(currentValue, previousEMA, alpha = 0.2) {
    if (previousEMA === null || previousEMA === undefined) return currentValue;
    return alpha * currentValue + (1 - alpha) * previousEMA;
  }

  /**
   * Buckets an array of numbers into defined histogram bins
   */
  static createHistogram(values = [], buckets = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000]) {
    const histogram = {};
    for (const bucket of buckets) {
      histogram[`le_${bucket}`] = 0;
    }
    histogram['le_inf'] = 0;

    for (const val of values) {
      let placed = false;
      for (const bucket of buckets) {
        if (val <= bucket) {
          histogram[`le_${bucket}`]++;
          placed = true;
          break;
        }
      }
      if (!placed) {
        histogram['le_inf']++;
      }
    }

    return histogram;
  }

  /**
   * Generates a random float in range [min, max]
   */
  static randomFloat(min, max) {
    return Math.random() * (max - min) + min;
  }

  /**
   * Generates a random integer in range [min, max] (inclusive)
   */
  static randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Clamps a value between min and max
   */
  static clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  /**
   * Rounds number to precision
   */
  static round(val, decimals = 2) {
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
  }
}

module.exports = MathUtils;
