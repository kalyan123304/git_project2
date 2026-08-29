/**
 * NEXUSDIST Load Balancer Base Class
 * Tracks instance health, active connections, latency EMA, and routing statistics
 */

const { ServiceStatus } = require('../constants/service-status');
const { getLogger } = require('../utils/logger');
const MathUtils = require('../utils/math');

class LoadBalancer {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.logger = getLogger(`load-balancer:${serviceName}`);
    this.instances = new Map(); // instanceId -> instance object
    this.stats = {
      totalRouted: 0,
      totalErrors: 0,
      routingHistory: []
    };
  }

  addInstance(instance) {
    if (!instance || !instance.id) {
      throw new Error('Invalid service instance definition');
    }

    this.instances.set(instance.id, {
      id: instance.id,
      serviceName: instance.serviceName || this.serviceName,
      url: instance.url,
      host: instance.host || 'localhost',
      port: instance.port,
      status: instance.status || ServiceStatus.HEALTHY,
      weight: instance.weight || 10,
      activeConnections: 0,
      totalRequests: 0,
      failedRequests: 0,
      lastLatencyMs: 0,
      latencyEMA: 10, // initial estimate 10ms
      lastHeartbeat: Date.now(),
      registeredAt: Date.now()
    });

    this.logger.debug(`Instance registered: ${instance.id} (${instance.url})`);
  }

  removeInstance(instanceId) {
    if (this.instances.has(instanceId)) {
      this.instances.delete(instanceId);
      this.logger.debug(`Instance removed: ${instanceId}`);
    }
  }

  updateInstanceStatus(instanceId, status) {
    const inst = this.instances.get(instanceId);
    if (inst) {
      inst.status = status;
      this.logger.debug(`Instance ${instanceId} status updated to ${status}`);
    }
  }

  getHealthyInstances() {
    const healthy = [];
    for (const inst of this.instances.values()) {
      if (inst.status === ServiceStatus.HEALTHY || inst.status === ServiceStatus.WARNING) {
        healthy.push(inst);
      }
    }
    return healthy;
  }

  recordConnectionStart(instanceId) {
    const inst = this.instances.get(instanceId);
    if (inst) {
      inst.activeConnections++;
      inst.totalRequests++;
      this.stats.totalRouted++;
    }
  }

  recordConnectionEnd(instanceId, latencyMs, isError = false) {
    const inst = this.instances.get(instanceId);
    if (inst) {
      inst.activeConnections = Math.max(0, inst.activeConnections - 1);
      inst.lastLatencyMs = latencyMs;
      inst.latencyEMA = MathUtils.exponentialMovingAverage(latencyMs, inst.latencyEMA, 0.2);

      if (isError) {
        inst.failedRequests++;
        this.stats.totalErrors++;
      }
    }
  }

  /**
   * Abstract select method to be implemented by algorithms
   */
  select(context = {}) {
    throw new Error('select() must be implemented by subclass');
  }

  getSnapshot() {
    const instancesList = Array.from(this.instances.values()).map(inst => ({
      id: inst.id,
      url: inst.url,
      status: inst.status,
      weight: inst.weight,
      activeConnections: inst.activeConnections,
      totalRequests: inst.totalRequests,
      failedRequests: inst.failedRequests,
      latencyEMA: Math.round(inst.latencyEMA * 100) / 100,
      lastLatencyMs: Math.round(inst.lastLatencyMs * 100) / 100
    }));

    return {
      serviceName: this.serviceName,
      totalInstances: this.instances.size,
      healthyInstances: this.getHealthyInstances().length,
      stats: {
        totalRouted: this.stats.totalRouted,
        totalErrors: this.stats.totalErrors
      },
      instances: instancesList
    };
  }
}

module.exports = LoadBalancer;
