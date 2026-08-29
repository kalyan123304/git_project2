/**
 * NEXUSDIST Service Discovery Client
 * Embedded in each microservice to auto-register, send heartbeats, and discover peer services
 */

const { serviceRegistry } = require('./service-registry');
const ServiceInstance = require('./service-instance');
const { getLogger } = require('../utils/logger');

class DiscoveryClient {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.host = options.host || 'localhost';
    this.port = options.port || 8080;
    this.weight = options.weight || 10;
    this.tags = options.tags || [];
    this.metadata = options.metadata || {};
    this.heartbeatIntervalMs = options.heartbeatIntervalMs || 5000;

    this.logger = getLogger(`discovery-client:${serviceName}`);
    this.instance = null;
    this.heartbeatTimer = null;
    this.registry = options.registry || serviceRegistry;
  }

  register() {
    this.instance = new ServiceInstance({
      serviceName: this.serviceName,
      host: this.host,
      port: this.port,
      url: `http://${this.host}:${this.port}`,
      weight: this.weight,
      tags: this.tags,
      metadata: this.metadata
    });

    this.registry.register(this.instance);

    this.heartbeatTimer = setInterval(() => {
      const memoryUsage = process.memoryUsage();
      const memoryMb = Math.round(memoryUsage.heapUsed / (1024 * 1024));

      this.registry.heartbeat(this.serviceName, this.instance.id, {
        memoryMb
      });
    }, this.heartbeatIntervalMs);

    if (this.heartbeatTimer.unref) this.heartbeatTimer.unref();
    this.logger.info(`Registered with Service Registry: ${this.instance.id}`);
    return this.instance;
  }

  deregister() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.instance) {
      this.registry.deregister(this.serviceName, this.instance.id);
      this.logger.info(`Deregistered from Service Registry: ${this.instance.id}`);
      this.instance = null;
    }
  }

  resolveService(targetServiceName) {
    const instances = this.registry.getHealthyInstances(targetServiceName);
    if (instances.length === 0) return null;
    // Simple round-robin or random pick
    const selected = instances[Math.floor(Math.random() * instances.length)];
    return selected.url;
  }

  getAllPeers() {
    return this.registry.getAllServices();
  }
}

module.exports = DiscoveryClient;
