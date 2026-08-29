/**
 * Unit Tests - Tiered Rate Limiter & Prometheus Telemetry Exporter
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const TieredRateLimiter = require('../../shared/rate-limiting/tiered-rate-limiter');
const PrometheusExporter = require('../../shared/metrics/prometheus-exporter');

describe('Tiered Rate Limiter & Metrics Exporter Tests', () => {
  it('should resolve anonymous tier by default', () => {
    const limiter = new TieredRateLimiter();
    const tier = limiter.resolveTier({});
    expect(tier).toBe('anonymous');
  });

  it('should resolve standard tier for authenticated users', () => {
    const limiter = new TieredRateLimiter();
    const tier = limiter.resolveTier({ user: { id: 'u123', role: 'user' } });
    expect(tier).toBe('standard');
  });

  it('should resolve enterprise tier for admin and api keys', () => {
    const limiter = new TieredRateLimiter();
    const tier = limiter.resolveTier({ headers: { 'x-user-role': 'enterprise' } });
    expect(tier).toBe('enterprise');
  });

  it('should allow requests within capacity and reject once exhausted', () => {
    const limiter = new TieredRateLimiter({
      anonymous: { capacity: 2, refillRate: 0.1 }
    });

    const res1 = limiter.consume('client-ip-1', 'anonymous', 1);
    expect(res1.allowed).toBe(true);
    expect(res1.remaining).toBe(1);

    const res2 = limiter.consume('client-ip-1', 'anonymous', 1);
    expect(res2.allowed).toBe(true);
    expect(res2.remaining).toBe(0);

    const res3 = limiter.consume('client-ip-1', 'anonymous', 1);
    expect(res3.allowed).toBe(false);
    expect(res3.retryAfterMs > 0).toBe(true);
  });

  it('should export metrics in valid Prometheus OpenMetrics format', () => {
    const sampleRegistry = [
      { name: 'http_requests_total', help: 'Total HTTP requests', type: 'counter', labels: { method: 'GET', code: '200' }, value: 150 },
      { name: 'heap_used_bytes', help: 'Current heap memory', type: 'gauge', labels: {}, value: 45200112 }
    ];

    const output = PrometheusExporter.format(sampleRegistry);
    expect(output.includes('# HELP http_requests_total Total HTTP requests')).toBe(true);
    expect(output.includes('# TYPE http_requests_total counter')).toBe(true);
    expect(output.includes('http_requests_total{method="GET",code="200"} 150')).toBe(true);
    expect(output.includes('heap_used_bytes 45200112')).toBe(true);
  });
});
