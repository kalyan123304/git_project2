/**
 * NEXUSDIST Load Balancer Module Factory and Aggregator
 */

const LoadBalancer = require('./load-balancer');
const RoundRobinBalancer = require('./round-robin');
const LeastConnectionsBalancer = require('./least-connections');
const WeightedResponseTimeBalancer = require('./weighted-response');
const IPHashBalancer = require('./ip-hash');
const RandomBalancer = require('./random-balancer');
const { LoadBalancerAlgorithm } = require('../constants/service-status');

class LoadBalancerFactory {
  static create(algorithm, serviceName, options = {}) {
    switch (algorithm) {
      case LoadBalancerAlgorithm.ROUND_ROBIN:
        return new RoundRobinBalancer(serviceName, options);
      case LoadBalancerAlgorithm.LEAST_CONNECTIONS:
        return new LeastConnectionsBalancer(serviceName, options);
      case LoadBalancerAlgorithm.WEIGHTED_RESPONSE_TIME:
        return new WeightedResponseTimeBalancer(serviceName, options);
      case LoadBalancerAlgorithm.IP_HASH:
        return new IPHashBalancer(serviceName, options);
      case LoadBalancerAlgorithm.RANDOM:
        return new RandomBalancer(serviceName, options);
      default:
        return new RoundRobinBalancer(serviceName, options);
    }
  }
}

module.exports = {
  LoadBalancer,
  RoundRobinBalancer,
  LeastConnectionsBalancer,
  WeightedResponseTimeBalancer,
  IPHashBalancer,
  RandomBalancer,
  LoadBalancerFactory,
  LoadBalancerAlgorithm
};
