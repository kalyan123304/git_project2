/**
 * NEXUSDIST - Cuckoo Filter Probabilistic Data Structure
 * Superior alternative to Bloom Filters (Fan et al. - CoNEXT 2014).
 * Supports dynamic item insertions, lookups, and deletions using partial-key cuckoo hashing
 * with $O(1)$ constant time operations and configurable bits-per-item false positive rates.
 */

'use strict';

const crypto = require('crypto');

class CuckooBucket {
  constructor(entriesPerBucket = 4) {
    this.entriesPerBucket = entriesPerBucket;
    this.fingerprints = []; // Array of integer fingerprints
  }

  isFull() {
    return this.fingerprints.length >= this.entriesPerBucket;
  }

  insert(fp) {
    if (!this.isFull()) {
      this.fingerprints.push(fp);
      return true;
    }
    return false;
  }

  contains(fp) {
    return this.fingerprints.includes(fp);
  }

  delete(fp) {
    const idx = this.fingerprints.indexOf(fp);
    if (idx !== -1) {
      this.fingerprints.splice(idx, 1);
      return true;
    }
    return false;
  }

  swapRandom(fp) {
    const randomIdx = Math.floor(Math.random() * this.fingerprints.length);
    const old = this.fingerprints[randomIdx];
    this.fingerprints[randomIdx] = fp;
    return old;
  }
}

class CuckooFilter {
  constructor(capacity = 10000, entriesPerBucket = 4, maxKicks = 500) {
    this.capacity = capacity;
    this.numBuckets = Math.ceil(capacity / entriesPerBucket);
    this.entriesPerBucket = entriesPerBucket;
    this.maxKicks = maxKicks;

    this.buckets = new Array(this.numBuckets).fill(null).map(() => new CuckooBucket(entriesPerBucket));
    this.count = 0;
  }

  _fingerprint(item) {
    const hash = crypto.createHash('md5').update(String(item)).digest();
    const fp = hash.readUInt16BE(0) & 0xFFFF;
    return fp === 0 ? 1 : fp; // Ensure non-zero fingerprint
  }

  _hash(item) {
    const hash = crypto.createHash('sha256').update(String(item)).digest();
    return hash.readUInt32BE(0) % this.numBuckets;
  }

  _hashFingerprint(fp) {
    const hash = crypto.createHash('sha256').update(String(fp)).digest();
    return hash.readUInt32BE(0) % this.numBuckets;
  }

  insert(item) {
    const fp = this._fingerprint(item);
    const i1 = this._hash(item);
    const i2 = (i1 ^ this._hashFingerprint(fp)) % this.numBuckets;

    // Try primary bucket
    if (this.buckets[i1].insert(fp)) {
      this.count++;
      return true;
    }

    // Try secondary bucket
    if (this.buckets[i2].insert(fp)) {
      this.count++;
      return true;
    }

    // Must kick existing entry (Cuckoo displacement loop)
    let currIdx = Math.random() < 0.5 ? i1 : i2;
    let currFp = fp;

    for (let k = 0; k < this.maxKicks; k++) {
      currFp = this.buckets[currIdx].swapRandom(currFp);
      currIdx = (currIdx ^ this._hashFingerprint(currFp)) % this.numBuckets;

      if (this.buckets[currIdx].insert(currFp)) {
        this.count++;
        return true;
      }
    }

    throw new Error('Cuckoo Filter is full (max kicks exceeded)');
  }

  contains(item) {
    const fp = this._fingerprint(item);
    const i1 = this._hash(item);
    const i2 = (i1 ^ this._hashFingerprint(fp)) % this.numBuckets;

    return this.buckets[i1].contains(fp) || this.buckets[i2].contains(fp);
  }

  delete(item) {
    const fp = this._fingerprint(item);
    const i1 = this._hash(item);
    const i2 = (i1 ^ this._hashFingerprint(fp)) % this.numBuckets;

    if (this.buckets[i1].delete(fp) || this.buckets[i2].delete(fp)) {
      this.count--;
      return true;
    }
    return false;
  }

  getSnapshot() {
    return {
      type: 'CuckooFilter',
      totalBuckets: this.numBuckets,
      entriesPerBucket: this.entriesPerBucket,
      itemCount: this.count,
      loadFactor: ((this.count / (this.numBuckets * this.entriesPerBucket)) * 100).toFixed(1) + '%'
    };
  }
}

module.exports = {
  CuckooBucket,
  CuckooFilter
};
