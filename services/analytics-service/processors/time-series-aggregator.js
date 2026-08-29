/**
 * NEXUSDIST Analytics Service - Time Series Aggregator
 * Computes statistical rollups, histograms, latency percentiles, and throughput trends
 */

const MathUtils = require('../../../shared/utils/math');

class TimeSeriesAggregator {
  constructor(maxDataPoints = 1000) {
    this.maxDataPoints = maxDataPoints;
    this.points = [];
  }

  recordMetric(metric) {
    this.points.push({
      timestamp: metric.timestamp || new Date().toISOString(),
      cpu: metric.cpu || 0,
      memory: metric.memory || 0,
      latency: metric.latency || 0,
      rps: metric.rps || 0,
      errors: metric.errors || 0
    });

    if (this.points.length > this.maxDataPoints) {
      this.points.shift();
    }
  }

  getRollup(intervalMinutes = 5) {
    const latencies = this.points.map(p => p.latency).filter(v => v > 0);
    const summary = MathUtils.latencySummary(latencies);

    const avgCpu = this.points.length > 0
      ? this.points.reduce((sum, p) => sum + p.cpu, 0) / this.points.length
      : 0;

    const avgMemory = this.points.length > 0
      ? this.points.reduce((sum, p) => sum + p.memory, 0) / this.points.length
      : 0;

    const totalRps = this.points.reduce((sum, p) => sum + p.rps, 0);

    return {
      pointsCount: this.points.length,
      avgCpuPercent: Math.round(avgCpu * 10) / 10,
      avgMemoryMb: Math.round(avgMemory),
      totalThroughput: totalRps,
      latency: summary,
      histogram: MathUtils.createHistogram(latencies)
    };
  }

  getTimeSeries(limit = 60) {
    return this.points.slice(-limit);
  }
}

module.exports = new TimeSeriesAggregator();
