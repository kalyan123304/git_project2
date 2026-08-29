/**
 * NEXUSDIST Weighted Shortest Response Time Load Balancer
 * Adapts dynamically to backend responsiveness using latency exponential moving average (EMA)
 */

const LoadBalancer = require('./load-balancer');

class WeightedResponseTimeBalancer extends LoadBalancer {
  select(context = {}) {
    const healthy = this.getHealthyInstances();
    if (healthy.length === 0) return null;
    if (healthy.length === 1) return healthy[0];

    // Compute score = latencyEMA * (1 + activeConnections / weight)
    let bestInstance = null;
    let lowestScore = Infinity;

    for (const inst of healthy) {
      const weight = inst.weight || 1;
      const latency = Math.max(1, inst.latencyEMA || 10);
      const penalty = 1 + (inst.activeConnections / weight);
      const score = latency * penalty;

      if (score < lowestScore) {
        lowestScore = score;
        bestInstance = inst;
      }
    }

    return bestInstance;
  }
}

module.exports = WeightedResponseTimeBalancer;
