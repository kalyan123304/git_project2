/**
 * NEXUSDIST Weighted Random Load Balancer
 */

const LoadBalancer = require('./load-balancer');

class RandomBalancer extends LoadBalancer {
  select(context = {}) {
    const healthy = this.getHealthyInstances();
    if (healthy.length === 0) return null;
    if (healthy.length === 1) return healthy[0];

    const totalWeight = healthy.reduce((acc, inst) => acc + (inst.weight || 1), 0);
    let randomVal = Math.random() * totalWeight;

    for (const inst of healthy) {
      randomVal -= (inst.weight || 1);
      if (randomVal <= 0) {
        return inst;
      }
    }

    return healthy[0];
  }
}

module.exports = RandomBalancer;
