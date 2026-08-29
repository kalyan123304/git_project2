/**
 * Unit Tests - Circuit Breaker State Machine & Metrics
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const CircuitBreaker = require('../../shared/circuit-breaker/circuit-breaker');
const { CircuitBreakerState } = require('../../shared/constants/service-status');

describe('Circuit Breaker Resilience Engine Tests', () => {
  it('should initialize in CLOSED state', () => {
    const cb = new CircuitBreaker('test-service', { failureThreshold: 3, resetTimeoutMs: 200 });
    expect(cb.state).toBe(CircuitBreakerState.CLOSED);
  });

  it('should successfully execute operations in CLOSED state', async () => {
    const cb = new CircuitBreaker('test-service');
    const result = await cb.execute(async () => 'success_payload');
    expect(result).toBe('success_payload');
    expect(cb.state).toBe(CircuitBreakerState.CLOSED);
  });

  it('should trip to OPEN when failures exceed threshold', async () => {
    const cb = new CircuitBreaker('test-service', { failureThreshold: 3, resetTimeoutMs: 500 });

    for (let i = 0; i < 3; i++) {
      try {
        await cb.execute(async () => { throw new Error('Service outage'); });
      } catch (e) {}
    }

    expect(cb.state).toBe(CircuitBreakerState.OPEN);
  });

  it('should fast-fail without calling action when OPEN', async () => {
    const cb = new CircuitBreaker('test-service', { failureThreshold: 1, resetTimeoutMs: 1000 });

    try {
      await cb.execute(async () => { throw new Error('fail'); });
    } catch (e) {}

    expect(cb.state).toBe(CircuitBreakerState.OPEN);

    let called = false;
    try {
      await cb.execute(async () => { called = true; return 1; });
    } catch (err) {
      expect(err.code).toBe('ERR_CIRCUIT_BREAKER_OPEN');
    }

    expect(called).toBe(false);
  });

  it('should transition to HALF_OPEN after reset timeout and recover on success', async () => {
    const cb = new CircuitBreaker('test-service', { failureThreshold: 1, resetTimeoutMs: 50, halfOpenProbesRequired: 1 });

    try {
      await cb.execute(async () => { throw new Error('fail'); });
    } catch (e) {}

    expect(cb.state).toBe(CircuitBreakerState.OPEN);

    // Wait for reset timeout
    await new Promise(r => setTimeout(r, 70));

    const result = await cb.execute(async () => 'recovered');
    expect(result).toBe('recovered');
    expect(cb.state).toBe(CircuitBreakerState.CLOSED);
  });

  it('should execute fallback function when open or failing', async () => {
    const cb = new CircuitBreaker('test-service', {
      failureThreshold: 1,
      fallback: async (err) => ({ fallback: true, error: err.message })
    });

    const res = await cb.execute(async () => { throw new Error('backend timeout'); });
    expect(res.fallback).toBe(true);
  });
});
