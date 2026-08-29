/**
 * NEXUSDIST Service Instance Model
 */

const { ServiceStatus } = require('../constants/service-status');
const { prefixedId } = require('../utils/id-generator');

class ServiceInstance {
  constructor(options = {}) {
    this.id = options.id || prefixedId(`inst_${options.serviceName || 'svc'}`);
    this.serviceName = options.serviceName || 'unknown-service';
    this.host = options.host || 'localhost';
    this.port = options.port || 8080;
    this.url = options.url || `http://${this.host}:${this.port}`;
    this.status = options.status || ServiceStatus.HEALTHY;
    this.version = options.version || '1.0.0';
    this.weight = options.weight || 10;
    this.tags = Array.isArray(options.tags) ? options.tags : [];
    this.metadata = options.metadata || {};
    this.endpoints = options.endpoints || [];

    this.registeredAt = options.registeredAt || new Date().toISOString();
    this.lastHeartbeat = options.lastHeartbeat || Date.now();
    this.ttlMs = options.ttlMs || 15000; // 15s heartbeat lease

    // Telemetry stats
    this.cpuPercent = options.cpuPercent || 0;
    this.memoryMb = options.memoryMb || 0;
    this.activeRequests = options.activeRequests || 0;
    this.totalRequests = options.totalRequests || 0;
    this.errorCount = options.errorCount || 0;
  }

  touch() {
    this.lastHeartbeat = Date.now();
  }

  isExpired() {
    return Date.now() - this.lastHeartbeat > this.ttlMs;
  }

  toJSON() {
    return {
      id: this.id,
      serviceName: this.serviceName,
      host: this.host,
      port: this.port,
      url: this.url,
      status: this.status,
      version: this.version,
      weight: this.weight,
      tags: this.tags,
      metadata: this.metadata,
      endpoints: this.endpoints,
      registeredAt: this.registeredAt,
      lastHeartbeat: new Date(this.lastHeartbeat).toISOString(),
      ttlMs: this.ttlMs,
      cpuPercent: this.cpuPercent,
      memoryMb: this.memoryMb,
      activeRequests: this.activeRequests,
      totalRequests: this.totalRequests,
      errorCount: this.errorCount
    };
  }
}

module.exports = ServiceInstance;
