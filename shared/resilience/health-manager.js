/**
 * NEXUSDIST Standardized Health, Readiness & Graceful Shutdown Manager
 * Provides Kubernetes-compliant liveness (/healthz), readiness (/readyz),
 * deep diagnostic inspection, and zero-downtime graceful shutdown orchestration.
 */

'use strict';

const EventEmitter = require('events');

class HealthManager extends EventEmitter {
  constructor(serviceName, options = {}) {
    super();
    this.serviceName = serviceName;
    this.version = options.version || '1.0.0';
    this.startTime = Date.now();
    this.isShuttingDown = false;
    this.isLiveState = true;
    this.readinessChecks = new Map();
    this.shutdownHooks = [];
    this.shutdownTimeoutMs = options.shutdownTimeoutMs || 10000;
  }

  /**
   * Register a named readiness dependency probe
   * @param {string} name - Subsystem name (e.g., 'database', 'discovery', 'cache')
   * @param {Function} checkFn - Async function returning boolean or status object
   */
  registerReadinessCheck(name, checkFn) {
    this.readinessChecks.set(name, checkFn);
  }

  /**
   * Unregister a named readiness check
   */
  unregisterReadinessCheck(name) {
    this.readinessChecks.delete(name);
  }

  /**
   * Register a graceful cleanup hook invoked during process termination
   * @param {string} name - Hook description
   * @param {Function} hookFn - Async teardown function
   */
  registerShutdownHook(name, hookFn) {
    this.shutdownHooks.push({ name, hookFn });
  }

  /**
   * Mark service as non-live (e.g., critical unrecoverable failure)
   */
  setLiveness(live) {
    this.isLiveState = Boolean(live);
  }

  /**
   * Execute liveness probe (/healthz)
   */
  async checkLiveness() {
    const uptimeSeconds = (Date.now() - this.startTime) / 1000;
    const isLive = this.isLiveState && !this.isShuttingDown;

    return {
      status: isLive ? 'UP' : 'DOWN',
      service: this.serviceName,
      version: this.version,
      uptime: uptimeSeconds,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Execute readiness probe (/readyz)
   */
  async checkReadiness() {
    if (this.isShuttingDown) {
      return {
        status: 'OUT_OF_SERVICE',
        service: this.serviceName,
        reason: 'Service is undergoing graceful shutdown',
        timestamp: new Date().toISOString()
      };
    }

    const checks = {};
    let isAllHealthy = true;

    for (const [name, checkFn] of this.readinessChecks.entries()) {
      try {
        const result = await Promise.resolve(checkFn());
        const ok = typeof result === 'boolean' ? result : (result && result.status !== 'DOWN');
        checks[name] = ok ? 'UP' : 'DOWN';
        if (!ok) isAllHealthy = false;
      } catch (err) {
        checks[name] = 'DOWN';
        isAllHealthy = false;
      }
    }

    return {
      status: isAllHealthy ? 'READY' : 'NOT_READY',
      service: this.serviceName,
      checks,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Deep diagnostics inspection (/health/deep)
   */
  async checkDeepDiagnostics() {
    const liveness = await this.checkLiveness();
    const readiness = await this.checkReadiness();
    const mem = process.memoryUsage();

    return {
      service: this.serviceName,
      version: this.version,
      liveness,
      readiness,
      system: {
        nodeVersion: process.version,
        pid: process.pid,
        memoryUsage: {
          heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
          heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
          rssMb: Math.round(mem.rss / (1024 * 1024))
        },
        uptime: process.uptime()
      },
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Perform graceful shutdown
   */
  async gracefulShutdown(signal = 'SIGTERM') {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;
    this.emit('shutdown:start', { signal });

    const results = [];
    for (const { name, hookFn } of this.shutdownHooks) {
      try {
        await Promise.race([
          Promise.resolve(hookFn()),
          new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout in ${name}`)), this.shutdownTimeoutMs))
        ]);
        results.push({ name, status: 'completed' });
      } catch (err) {
        results.push({ name, status: 'failed', error: err.message });
      }
    }

    this.emit('shutdown:complete', { signal, results });
    return results;
  }
}

module.exports = HealthManager;
