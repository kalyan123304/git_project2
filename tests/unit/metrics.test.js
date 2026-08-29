/**
 * Unit Tests - Prometheus-Style Metrics Registry
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { Counter, Gauge, Histogram, MetricsRegistry } = require('../../shared/metrics');

describe('Prometheus Metrics Registry Tests', () => {
  it('Counter should increment monotonically with labels', () => {
    const counter = new Counter('http_requests_total', 'Total HTTP requests', ['method', 'status']);
    counter.inc({ method: 'GET', status: '200' }, 5);
    counter.inc({ method: 'GET', status: '200' }, 3);
    counter.inc({ method: 'POST', status: '201' }, 2);

    expect(counter.get({ method: 'GET', status: '200' })).toBe(8);
    expect(counter.get({ method: 'POST', status: '201' })).toBe(2);
  });

  it('Gauge should set, inc and dec value', () => {
    const gauge = new Gauge('active_connections', 'Active TCP connections');
    gauge.set({}, 10);
    gauge.inc({}, 5);
    gauge.dec({}, 3);

    expect(gauge.get({})).toBe(12);
  });

  it('Histogram should observe latency samples and calculate percentiles', () => {
    const hist = new Histogram('http_request_duration_seconds', 'Duration in seconds', [], [0.01, 0.05, 0.1, 0.5, 1.0]);

    for (let i = 1; i <= 100; i++) {
      hist.observe({}, i * 0.005); // 0.005 to 0.5
    }

    const collected = hist.collect();
    expect(collected.length).toBe(1);
    expect(collected[0].count).toBe(100);
    expect(collected[0].p50).toBeGreaterThanOrEqual(0.24);
    expect(collected[0].p99).toBeGreaterThanOrEqual(0.48);
  });

  it('MetricsRegistry should format output to Prometheus plaintext', () => {
    const registry = new MetricsRegistry();
    const c = registry.counter('cluster_events', 'Events count', ['type']);
    c.inc({ type: 'TASK_DONE' }, 42);

    const prom = registry.toPrometheusFormat();
    expect(prom).toContain('# HELP cluster_events Events count');
    expect(prom).toContain('# TYPE cluster_events counter');
    expect(prom).toContain('cluster_events{type="TASK_DONE"} 42');
  });
});
