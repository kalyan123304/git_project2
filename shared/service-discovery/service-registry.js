/**
 * NEXUSDIST Central Service Discovery Registry
 * Manages service registrations, heartbeats, TTL expirations, and instance querying
 */

const ServiceInstance = require('./service-instance');
const { ServiceStatus } = require('../constants/service-status');
const { getLogger } = require('../utils/logger');

class ServiceRegistry {
  constructor(options = {}) {
    this.services = new Map(); // serviceName -> Map(instanceId -> ServiceInstance)
    this.logger = getLogger('service-registry');
    this.reaperIntervalMs = options.reaperIntervalMs || 5000;
    this.listeners = [];

    // Start background TTL reaper
    this.reaperTimer = setInterval(() => this._reapExpiredInstances(), this.reaperIntervalMs);
    if (this.reaperTimer.unref) this.reaperTimer.unref();
  }

  onRegistryChange(fn) {
    if (typeof fn === 'function') this.listeners.push(fn);
  }

  _notifyChange(type, serviceName, instance) {
    const event = { type, serviceName, instance: instance.toJSON ? instance.toJSON() : instance, timestamp: new Date().toISOString() };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        this.logger.error(`Error in registry change listener: ${err.message}`);
      }
    }
  }

  register(instanceData) {
    const instance = instanceData instanceof ServiceInstance ? instanceData : new ServiceInstance(instanceData);
    const svcName = instance.serviceName;

    if (!this.services.has(svcName)) {
      this.services.set(svcName, new Map());
    }

    const instanceMap = this.services.get(svcName);
    const isNew = !instanceMap.has(instance.id);
    instanceMap.set(instance.id, instance);

    this.logger.info(`Service registered: ${svcName} [${instance.id}] at ${instance.url}`);
    this._notifyChange(isNew ? 'REGISTERED' : 'UPDATED', svcName, instance);
    return instance;
  }

  deregister(serviceName, instanceId) {
    if (!this.services.has(serviceName)) return false;
    const instanceMap = this.services.get(serviceName);
    const instance = instanceMap.get(instanceId);

    if (instance) {
      instanceMap.delete(instanceId);
      if (instanceMap.size === 0) {
        this.services.delete(serviceName);
      }
      this.logger.info(`Service deregistered: ${serviceName} [${instanceId}]`);
      this._notifyChange('DEREGISTERED', serviceName, instance);
      return true;
    }
    return false;
  }

  heartbeat(serviceName, instanceId, telemetry = {}) {
    if (!this.services.has(serviceName)) return false;
    const instance = this.services.get(serviceName).get(instanceId);

    if (instance) {
      instance.touch();
      if (telemetry.status) instance.status = telemetry.status;
      if (telemetry.cpuPercent !== undefined) instance.cpuPercent = telemetry.cpuPercent;
      if (telemetry.memoryMb !== undefined) instance.memoryMb = telemetry.memoryMb;
      if (telemetry.activeRequests !== undefined) instance.activeRequests = telemetry.activeRequests;
      if (telemetry.totalRequests !== undefined) instance.totalRequests = telemetry.totalRequests;
      if (telemetry.errorCount !== undefined) instance.errorCount = telemetry.errorCount;
      return true;
    }
    return false;
  }

  getInstance(serviceName, instanceId) {
    if (!this.services.has(serviceName)) return null;
    return this.services.get(serviceName).get(instanceId) || null;
  }

  getInstances(serviceName) {
    if (!this.services.has(serviceName)) return [];
    return Array.from(this.services.get(serviceName).values());
  }

  getHealthyInstances(serviceName) {
    const instances = this.getInstances(serviceName);
    return instances.filter(i => (i.status === ServiceStatus.HEALTHY || i.status === ServiceStatus.WARNING) && !i.isExpired());
  }

  getAllServices() {
    const summary = {};
    for (const [svcName, instanceMap] of this.services.entries()) {
      const instances = Array.from(instanceMap.values()).map(i => i.toJSON());
      const healthyCount = instances.filter(i => i.status === ServiceStatus.HEALTHY).length;
      summary[svcName] = {
        serviceName: svcName,
        totalInstances: instances.length,
        healthyInstances: healthyCount,
        instances
      };
    }
    return summary;
  }

  _reapExpiredInstances() {
    for (const [svcName, instanceMap] of this.services.entries()) {
      for (const [instId, inst] of instanceMap.entries()) {
        if (inst.isExpired()) {
          this.logger.warn(`Instance heartbeat expired: ${svcName} [${instId}], marking OFFLINE`);
          inst.status = ServiceStatus.OFFLINE;
          this._notifyChange('EXPIRED', svcName, inst);
        }
      }
    }
  }

  stop() {
    if (this.reaperTimer) {
      clearInterval(this.reaperTimer);
    }
  }
}

const defaultRegistry = new ServiceRegistry();

module.exports = {
  ServiceRegistry,
  serviceRegistry: defaultRegistry
};
