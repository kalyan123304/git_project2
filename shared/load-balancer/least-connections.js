/**
 * NEXUSDIST Least Connections Load Balancer
 * Routes traffic to the instance with the fewest active requests / connections
 */

const LoadBalancer = require('./load-balancer');

class LeastConnectionsBalancer extends LoadBalancer {
  select(context = {}) {
    const healthy = this.getHealthyInstances();
    if (healthy.length === 0) return null;
    if (healthy.length === 1) return healthy[0];

    // Find instance with lowest activeConnections normalized by weight
    let bestInstance = null;
    let lowestScore = Infinity;

    for (const inst of healthy) {
      const weight = inst.weight || 1;
      // Score = activeConnections / weight (lower is better)
      const score = inst.activeConnections / weight;

      if (score < lowestScore) {
        lowestScore = score;
        bestInstance = inst;
      } else if (score === lowestScore) {
        // Tie-breaker: choose lower latency EMA
        if (inst.latencyEMA < (bestInstance ? bestInstance.latencyEMA : Infinity)) {
          bestInstance = inst;
        }
      }
    }

    return bestInstance;
  }
}

module.exports = LeastConnectionsBalancer;
