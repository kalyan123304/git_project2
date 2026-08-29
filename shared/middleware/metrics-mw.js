/**
 * NEXUSDIST Metrics Collection Middleware
 * Collects latency, request throughput, status codes, and error ratios
 */

const MathUtils = require('../utils/math');

class MetricsMiddleware {
  constructor(serviceName) {
    this.serviceName = serviceName;
    this.totalRequests = 0;
    this.totalErrors = 0;
    this.statusCodes = {};
    this.latencies = [];
    this.maxLatencyHistory = 500;
  }

  middleware() {
    return (req, res, next) => {
      const startTime = Date.now();
      this.totalRequests++;

      const originalEnd = res.end;
      res.end = (...args) => {
        const duration = Date.now() - startTime;
        const statusCode = res.statusCode || 200;

        this.statusCodes[statusCode] = (this.statusCodes[statusCode] || 0) + 1;
        if (statusCode >= 400) {
          this.totalErrors++;
        }

        this.latencies.push(duration);
        if (this.latencies.length > this.maxLatencyHistory) {
          this.latencies.shift();
        }

        return originalEnd.apply(res, args);
      };

      next();
    };
  }

  getMetrics() {
    const summary = MathUtils.latencySummary(this.latencies);
    const errorRate = this.totalRequests > 0 ? (this.totalErrors / this.totalRequests) * 100 : 0;

    return {
      service: this.serviceName,
      totalRequests: this.totalRequests,
      totalErrors: this.totalErrors,
      errorRatePercent: Math.round(errorRate * 100) / 100,
      statusCodes: this.statusCodes,
      latency: summary,
      histogram: MathUtils.createHistogram(this.latencies)
    };
  }
}

module.exports = MetricsMiddleware;
