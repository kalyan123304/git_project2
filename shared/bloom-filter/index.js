/**
 * NEXUSDIST - Scalable Bloom Filter & Counting Bloom Filter Engine
 * High-performance probabilistic data structures for fast distributed set membership,
 * database read avoidance, cache filtering, and duplicate event detection.
 */

'use strict';

const crypto = require('crypto');

class BloomFilter {
  /**
   * @param {number} expectedItems - Expected number of items to insert (n)
   * @param {number} falsePositiveRate - Desired false positive probability (p), e.g. 0.01 for 1%
   */
  constructor(expectedItems = 10000, falsePositiveRate = 0.01) {
    this.expectedItems = Math.max(10, expectedItems);
    this.falsePositiveRate = Math.min(0.5, Math.max(0.0001, falsePositiveRate));

    // Calculate optimal bit array size (m = - (n * ln(p)) / (ln(2)^2))
    this.size = Math.ceil(-1 * (this.expectedItems * Math.log(this.falsePositiveRate)) / Math.pow(Math.log(2), 2));

    // Calculate optimal number of hash functions (k = (m / n) * ln(2))
    this.numHashes = Math.max(1, Math.round((this.size / this.expectedItems) * Math.log(2)));

    // Uint32Array bitset
    this.bitArray = new Uint32Array(Math.ceil(this.size / 32));
    this.count = 0;
  }

  /**
   * Generates k hash values using Kirsch-Mitzenmacher optimization:
   * g_i(x) = h1(x) + i * h2(x) mod m
   */
  _getHashes(element) {
    const str = String(element);
    const hash = crypto.createHash('sha256').update(str).digest();

    const h1 = hash.readUInt32BE(0);
    const h2 = hash.readUInt32BE(4) || 1;

    const indices = [];
    for (let i = 0; i < this.numHashes; i++) {
      const combined = (h1 + i * h2) >>> 0;
      indices.push(combined % this.size);
    }
    return indices;
  }

  add(element) {
    const indices = this._getHashes(element);
    for (const bitIndex of indices) {
      const arrayIndex = Math.floor(bitIndex / 32);
      const bitPosition = bitIndex % 32;
      this.bitArray[arrayIndex] |= (1 << bitPosition);
    }
    this.count += 1;
  }

  has(element) {
    const indices = this._getHashes(element);
    for (const bitIndex of indices) {
      const arrayIndex = Math.floor(bitIndex / 32);
      const bitPosition = bitIndex % 32;
      if ((this.bitArray[arrayIndex] & (1 << bitPosition)) === 0) {
        return false; // Definitely not in set
      }
    }
    return true; // Probably in set
  }

  clear() {
    this.bitArray.fill(0);
    this.count = 0;
  }

  getEstimatedFalsePositiveRate() {
    // Current false positive rate based on inserted items
    return Math.pow(1 - Math.exp(-1 * (this.numHashes * this.count) / this.size), this.numHashes);
  }

  getStats() {
    let setBits = 0;
    for (let i = 0; i < this.bitArray.length; i++) {
      let v = this.bitArray[i];
      while (v) {
        v &= (v - 1);
        setBits++;
      }
    }

    return {
      sizeBits: this.size,
      sizeBytes: this.bitArray.byteLength,
      numHashes: this.numHashes,
      insertedCount: this.count,
      bitsSet: setBits,
      fillRatio: Number((setBits / this.size).toFixed(4)),
      currentFalsePositiveRate: Number(this.getEstimatedFalsePositiveRate().toFixed(6))
    };
  }
}

class CountingBloomFilter {
  constructor(expectedItems = 5000, falsePositiveRate = 0.01) {
    this.expectedItems = expectedItems;
    this.falsePositiveRate = falsePositiveRate;
    this.size = Math.ceil(-1 * (this.expectedItems * Math.log(this.falsePositiveRate)) / Math.pow(Math.log(2), 2));
    this.numHashes = Math.max(1, Math.round((this.size / this.expectedItems) * Math.log(2)));

    // 4-bit / 8-bit counters
    this.counters = new Uint8Array(this.size);
    this.count = 0;
  }

  _getHashes(element) {
    const str = String(element);
    const hash = crypto.createHash('sha256').update(str).digest();
    const h1 = hash.readUInt32BE(0);
    const h2 = hash.readUInt32BE(4) || 1;

    const indices = [];
    for (let i = 0; i < this.numHashes; i++) {
      indices.push(((h1 + i * h2) >>> 0) % this.size);
    }
    return indices;
  }

  add(element) {
    const indices = this._getHashes(element);
    for (const idx of indices) {
      if (this.counters[idx] < 255) {
        this.counters[idx] += 1;
      }
    }
    this.count += 1;
  }

  remove(element) {
    if (!this.has(element)) return false;

    const indices = this._getHashes(element);
    for (const idx of indices) {
      if (this.counters[idx] > 0) {
        this.counters[idx] -= 1;
      }
    }
    this.count = Math.max(0, this.count - 1);
    return true;
  }

  has(element) {
    const indices = this._getHashes(element);
    for (const idx of indices) {
      if (this.counters[idx] === 0) {
        return false;
      }
    }
    return true;
  }

  clear() {
    this.counters.fill(0);
    this.count = 0;
  }

  getStats() {
    let nonZero = 0;
    for (let i = 0; i < this.counters.length; i++) {
      if (this.counters[i] > 0) nonZero++;
    }
    return {
      sizeCounters: this.size,
      sizeBytes: this.counters.byteLength,
      numHashes: this.numHashes,
      insertedCount: this.count,
      activeCounters: nonZero,
      fillRatio: Number((nonZero / this.size).toFixed(4))
    };
  }
}

class ScalableBloomFilter {
  constructor(initialCapacity = 1000, falsePositiveRate = 0.001, scalingFactor = 2, tighteningRatio = 0.85) {
    this.initialCapacity = initialCapacity;
    this.falsePositiveRate = falsePositiveRate;
    this.scalingFactor = scalingFactor;
    this.tighteningRatio = tighteningRatio;

    this.filters = [];
    this._addFilter();
  }

  _addFilter() {
    const stage = this.filters.length;
    const capacity = Math.floor(this.initialCapacity * Math.pow(this.scalingFactor, stage));
    const targetFp = this.falsePositiveRate * Math.pow(this.tighteningRatio, stage);
    const filter = new BloomFilter(capacity, targetFp);
    this.filters.push(filter);
    return filter;
  }

  add(element) {
    if (this.has(element)) return;

    let currentFilter = this.filters[this.filters.length - 1];
    if (currentFilter.count >= currentFilter.expectedItems) {
      currentFilter = this._addFilter();
    }

    currentFilter.add(element);
  }

  has(element) {
    for (let i = this.filters.length - 1; i >= 0; i--) {
      if (this.filters[i].has(element)) {
        return true;
      }
    }
    return false;
  }

  getTotalCount() {
    return this.filters.reduce((sum, f) => sum + f.count, 0);
  }

  getStats() {
    return {
      filterStages: this.filters.length,
      totalInsertedCount: this.getTotalCount(),
      stages: this.filters.map((f, idx) => ({ stage: idx, ...f.getStats() }))
    };
  }
}

module.exports = {
  BloomFilter,
  CountingBloomFilter,
  ScalableBloomFilter
};
