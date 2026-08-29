/**
 * NEXUSDIST Service Discovery Module Aggregator
 */

const ServiceInstance = require('./service-instance');
const { ServiceRegistry, serviceRegistry } = require('./service-registry');
const HealthChecker = require('./health-checker');
const DiscoveryClient = require('./discovery-client');

module.exports = {
  ServiceInstance,
  ServiceRegistry,
  serviceRegistry,
  HealthChecker,
  DiscoveryClient
};
