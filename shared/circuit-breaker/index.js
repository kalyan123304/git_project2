/**
 * NEXUSDIST Circuit Breaker Module Aggregator
 */

const CircuitBreaker = require('./circuit-breaker');
const { CircuitBreakerManager, circuitBreakerManager } = require('./circuit-breaker-manager');
const BreakerMetricsCollector = require('./breaker-metrics');

const defaultMetricsCollector = new BreakerMetricsCollector(circuitBreakerManager);

module.exports = {
  CircuitBreaker,
  CircuitBreakerManager,
  circuitBreakerManager,
  BreakerMetricsCollector,
  breakerMetricsCollector: defaultMetricsCollector
};
