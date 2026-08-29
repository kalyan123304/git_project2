/**
 * Unit Tests - Token Bucket, Leaky Bucket & Sliding Window Rate Limiters
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const TokenBucket = require('../../shared/rate-limiter/token-bucket');
const LeakyBucket = require('../../shared/rate-limiter/leaky-bucket');
const SlidingWindow = require('../../shared/rate-limiter/sliding-window');

describe('Rate Limiting Algorithms Tests', () => {
  it('TokenBucket should allow requests within capacity and consume tokens', () => {
    const tb = new TokenBucket({ capacity: 10, refillRate: 2 });
    expect(tb.consume('ip-1', 5).allowed).toBe(true);
    expect(tb.consume('ip-1', 5).allowed).toBe(true);
    expect(tb.consume('ip-1', 1).allowed).toBe(false);
    tb.stop();
  });

  it('TokenBucket should refill tokens over time up to capacity', async () => {
    const tb = new TokenBucket({ capacity: 10, refillRate: 50 });
    tb.consume('ip-2', 10);
    expect(tb.consume('ip-2', 1).allowed).toBe(false);

    await new Promise(r => setTimeout(r, 60));
    expect(tb.consume('ip-2', 1).allowed).toBe(true);
    tb.stop();
  });

  it('LeakyBucket should leak at constant rate', async () => {
    const lb = new LeakyBucket({ capacity: 10, leakRate: 50 });
    expect(lb.consume('ip-3', 8).allowed).toBe(true);
    expect(lb.consume('ip-3', 3).allowed).toBe(false);

    await new Promise(r => setTimeout(r, 80));
    expect(lb.consume('ip-3', 2).allowed).toBe(true);
  });

  it('SlidingWindow should enforce exact sliding time window limits', async () => {
    const sw = new SlidingWindow({ maxRequests: 5, windowMs: 100 });
    for (let i = 0; i < 5; i++) {
      expect(sw.consume('client-1').allowed).toBe(true);
    }
    expect(sw.consume('client-1').allowed).toBe(false);

    // Wait for window to slide
    await new Promise(r => setTimeout(r, 120));
    expect(sw.consume('client-1').allowed).toBe(true);
  });
});
