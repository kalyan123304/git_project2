/**
 * Unit Tests - Distributed Cache & 2Q Replacement
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { TwoQueueCache } = require('../../shared/distributed-cache');

describe('Distributed Multi-Tier Cache Tests', () => {
  it('should store and retrieve cached items', () => {
    const cache = new TwoQueueCache(100);
    cache.set('session:1', { user: 'admin' });
    expect(cache.get('session:1')).toEqual({ user: 'admin' });
    expect(cache.get('non_existent')).toBe(null);
    cache.destroy();
  });

  it('should promote item from A1 to Am on multiple accesses', () => {
    const cache = new TwoQueueCache(50);
    cache.set('hot_item', 'hot_val');
    expect(cache.entries.get('hot_item').listType).toBe('A1');

    cache.get('hot_item'); // Second access triggers promotion to Am
    expect(cache.entries.get('hot_item').listType).toBe('Am');
    cache.destroy();
  });

  it('should evict least recently used items when capacity is reached', () => {
    const cache = new TwoQueueCache(10);
    for (let i = 0; i < 20; i++) {
      cache.set(`key_${i}`, `val_${i}`);
    }

    expect(cache.entries.size).toBeLessThanOrEqual(10);
    cache.destroy();
  });

  it('fetchOrCompute singleflight should coalesce concurrent fetches', async () => {
    const cache = new TwoQueueCache(50);
    let computationCount = 0;

    const compute = async () => {
      computationCount += 1;
      await new Promise(r => setTimeout(r, 25));
      return 'expensive_computation_result';
    };

    const results = await Promise.all([
      cache.fetchOrCompute('heavy_key', compute),
      cache.fetchOrCompute('heavy_key', compute),
      cache.fetchOrCompute('heavy_key', compute)
    ]);

    expect(computationCount).toBe(1);
    expect(results[0]).toBe('expensive_computation_result');
    expect(results[1]).toBe('expensive_computation_result');
    expect(results[2]).toBe('expensive_computation_result');
    cache.destroy();
  });
});
