/**
 * NEXUSDIST Weighted Round Robin Load Balancer
 * Distributes requests smoothly across healthy instances with consideration for instance weights
 */

const LoadBalancer = require('./load-balancer');

class RoundRobinBalancer extends LoadBalancer {
  constructor(serviceName, options = {}) {
    super(serviceName, options);
    this.currentIndex = 0;
    this.currentWeight = 0;
  }

  select(context = {}) {
    const healthy = this.getHealthyInstances();
    if (healthy.length === 0) return null;
    if (healthy.length === 1) return healthy[0];

    // Smooth weighted round robin
    const maxWeight = Math.max(...healthy.map(i => i.weight || 1));
    const gcdWeight = this._gcdArray(healthy.map(i => i.weight || 1));

    while (true) {
      this.currentIndex = (this.currentIndex + 1) % healthy.length;
      if (this.currentIndex === 0) {
        this.currentWeight = this.currentWeight - gcdWeight;
        if (this.currentWeight <= 0) {
          this.currentWeight = maxWeight;
          if (this.currentWeight === 0) return null;
        }
      }

      const candidate = healthy[this.currentIndex];
      if ((candidate.weight || 1) >= this.currentWeight) {
        return candidate;
      }
    }
  }

  _gcd(a, b) {
    while (b) {
      const temp = b;
      b = a % b;
      a = temp;
    }
    return a;
  }

  _gcdArray(arr) {
    let result = arr[0] || 1;
    for (let i = 1; i < arr.length; i++) {
      result = this._gcd(result, arr[i] || 1);
    }
    return result;
  }
}

module.exports = RoundRobinBalancer;
