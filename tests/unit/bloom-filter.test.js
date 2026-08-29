/**
 * Unit Tests - Bloom Filter & Counting Bloom Filter
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { BloomFilter, CountingBloomFilter, ScalableBloomFilter } = require('../../shared/bloom-filter');

describe('Bloom Filter & Set Membership Tests', () => {
  it('BloomFilter should correctly identify added elements without false negatives', () => {
    const bf = new BloomFilter(1000, 0.01);
    const words = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'];
    words.forEach(w => bf.add(w));

    words.forEach(w => {
      expect(bf.has(w)).toBe(true);
    });

    expect(bf.has('non_existent_element_xyz')).toBe(false);
  });

  it('CountingBloomFilter should support element additions and removals', () => {
    const cbf = new CountingBloomFilter(500, 0.01);
    cbf.add('session_token_123');
    expect(cbf.has('session_token_123')).toBe(true);

    cbf.remove('session_token_123');
    expect(cbf.has('session_token_123')).toBe(false);
  });

  it('ScalableBloomFilter should dynamically grow capacity as elements are inserted', () => {
    const sbf = new ScalableBloomFilter(50, 0.01, 2);
    for (let i = 0; i < 200; i++) {
      sbf.add(`key_${i}`);
    }

    expect(sbf.filters.length).toBeGreaterThan(1);
    for (let i = 0; i < 200; i++) {
      expect(sbf.has(`key_${i}`)).toBe(true);
    }
  });
});
