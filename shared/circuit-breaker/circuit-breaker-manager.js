/**
 * NEXUSDIST Circuit Breaker Registry and Fleet Manager
 */

const CircuitBreaker = require('./circuit-breaker');
const { getLogger } = require('../utils/logger');

class CircuitBreakerManager {
  constructor() {
    this.breakers = new Map();
    this.logger = getLogger('circuit-breaker-manager');
  }

  getBreaker(serviceName, options = {}) {
    if (!this.breakers.has(serviceName)) {
      const breaker = new CircuitBreaker(serviceName, options);
      this.breakers.set(serviceName, breaker);
      this.logger.debug(`Registered Circuit Breaker for service: ${serviceName}`);
    }
    return this.breakers.get(serviceName);
  }

  hasBreaker(serviceName) {
    return this.breakers.has(serviceName);
  }

  trip(serviceName, reason = 'Administrative trip') {
    const breaker = this.getBreaker(serviceName);
    breaker.trip(reason);
    return breaker.getSnapshot();
  }

  reset(serviceName) {
    const breaker = this.getBreaker(serviceName);
    breaker.reset();
    return breaker.getSnapshot();
  }

  resetAll() {
    for (const breaker of this.breakers.values()) {
      breaker.reset();
    }
  }

  getAllSnapshots() {
    const snapshots = {};
    for (const [name, breaker] of this.breakers.entries()) {
      snapshots[name] = breaker.getSnapshot();
    }
    return snapshots;
  }
}

const defaultManager = new CircuitBreakerManager();

module.exports = {
  CircuitBreakerManager,
  circuitBreakerManager: defaultManager
};
