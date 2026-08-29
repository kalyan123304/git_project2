/**
 * Unit Tests - Standardized Health Manager, Probes & Graceful Shutdown
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const HealthManager = require('../../shared/resilience/health-manager');

describe('Health & Graceful Shutdown Manager Tests', () => {
  it('should report healthy liveness by default', async () => {
    const hm = new HealthManager('test-service', { version: '1.0.0' });
    const live = await hm.checkLiveness();

    expect(live.status).toBe('UP');
    expect(live.service).toBe('test-service');
    expect(live.version).toBe('1.0.0');
    expect(typeof live.uptime).toBe('number');
  });

  it('should report correct readiness when checks succeed', async () => {
    const hm = new HealthManager('test-service');
    hm.registerReadinessCheck('database', () => true);
    hm.registerReadinessCheck('cache', async () => true);

    const ready = await hm.checkReadiness();
    expect(ready.status).toBe('READY');
    expect(ready.checks.database).toBe('UP');
    expect(ready.checks.cache).toBe('UP');
  });

  it('should report NOT_READY when any readiness check fails', async () => {
    const hm = new HealthManager('test-service');
    hm.registerReadinessCheck('database', () => true);
    hm.registerReadinessCheck('kafka', () => false);

    const ready = await hm.checkReadiness();
    expect(ready.status).toBe('NOT_READY');
    expect(ready.checks.database).toBe('UP');
    expect(ready.checks.kafka).toBe('DOWN');
  });

  it('should provide deep diagnostics inspection with memory metrics', async () => {
    const hm = new HealthManager('gateway-service');
    const diag = await hm.checkDeepDiagnostics();

    expect(diag.service).toBe('gateway-service');
    expect(diag.system.pid).toBe(process.pid);
    expect(typeof diag.system.memoryUsage.heapUsedMb).toBe('number');
  });

  it('should execute registered shutdown hooks on gracefulShutdown()', async () => {
    const hm = new HealthManager('shutdown-test-service');
    let hook1Called = false;
    let hook2Called = false;

    hm.registerShutdownHook('hook1', () => { hook1Called = true; });
    hm.registerShutdownHook('hook2', async () => { hook2Called = true; });

    const results = await hm.gracefulShutdown('SIGTERM');
    expect(hook1Called).toBe(true);
    expect(hook2Called).toBe(true);
    expect(results.length).toBe(2);

    const ready = await hm.checkReadiness();
    expect(ready.status).toBe('OUT_OF_SERVICE');
  });
});
