/**
 * Chaos Engineering Suite - Circuit Breaker Dynamic Degradation & Healing
 * Injects downstream RPC errors and latency to test automated circuit tripping,
 * fast-failing, and half-open state healing.
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const CircuitBreaker = require('../../shared/circuit-breaker/circuit-breaker');
const { CircuitBreakerState } = require('../../shared/constants/service-status');

describe('Chaos Engineering - Circuit Breaker Failure Injection & Recovery', () => {
  it('should trip to OPEN under severe upstream error rate', async () => {
    const cb = new CircuitBreaker('chaos-target-service', {
      failureThreshold: 4,
      resetTimeoutMs: 150
    });

    let callsMade = 0;
    const failingService = async () => {
      callsMade++;
      throw new Error('Downstream network timeout');
    };

    for (let i = 0; i < 4; i++) {
      try {
        await cb.execute(failingService);
      } catch (e) {}
    }

    expect(cb.state).toBe(CircuitBreakerState.OPEN);
    expect(callsMade).toBe(4);

    // Fast-fail subsequent calls immediately without touching target service
    try {
      await cb.execute(failingService);
    } catch (e) {}

    expect(callsMade).toBe(4); // Did not increase
  });

  it('should transition to HALF-OPEN after reset timeout and heal to CLOSED upon recovery', async () => {
    const cb = new CircuitBreaker('chaos-healing-service', {
      failureThreshold: 2,
      resetTimeoutMs: 50,
      halfOpenSuccessThreshold: 2
    });

    // Trip the breaker
    for (let i = 0; i < 2; i++) {
      try {
        await cb.execute(async () => { throw new Error('fail'); });
      } catch (e) {}
    }
    expect(cb.state).toBe(CircuitBreakerState.OPEN);

    // Wait for reset timeout
    await new Promise((resolve) => setTimeout(resolve, 70));

    // Next successful execution transitions state
    const result1 = await cb.execute(async () => 'recovered_1');
    expect(result1).toBe('recovered_1');

    const result2 = await cb.execute(async () => 'recovered_2');
    expect(result2).toBe('recovered_2');

    expect(cb.state).toBe(CircuitBreakerState.CLOSED);
  });
});
