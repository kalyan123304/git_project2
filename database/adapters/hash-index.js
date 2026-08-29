/**
 * NEXUSDIST - Extendable Hashing Database Index
 * Dynamic hashing index that grows and shrinks smoothly without full-table rehashing.
 * Uses global and local directory depth with $O(1)$ equality lookups and bucket splitting.
 */

'use strict';

const crypto = require('crypto');

function hashInt(key) {
  const hash = crypto.createHash('md5').update(String(key)).digest().readUInt32BE(0);
  return hash;
}

class HashBucket {
  constructor(localDepth, capacity = 16) {
    this.localDepth = localDepth;
    this.capacity = capacity;
    this.entries = new Map(); // key -> rowId
  }

  isFull() {
    return this.entries.size >= this.capacity;
  }

  put(key, rowId) {
    this.entries.set(key, rowId);
  }

  get(key) {
    return this.entries.get(key);
  }

  delete(key) {
    return this.entries.delete(key);
  }
}

class ExtendableHashIndex {
  constructor(options = {}) {
    this.globalDepth = options.initialDepth || 1;
    this.bucketCapacity = options.bucketCapacity || 16;

    // Directory of pointers to buckets: size = 2 ^ globalDepth
    const dirSize = 1 << this.globalDepth;
    this.directory = new Array(dirSize);

    const initialBucket = new HashBucket(this.globalDepth, this.bucketCapacity);
    for (let i = 0; i < dirSize; i++) {
      this.directory[i] = initialBucket;
    }

    this.size = 0;
  }

  _getDirectoryIndex(hash) {
    // Mask lowest globalDepth bits
    const mask = (1 << this.globalDepth) - 1;
    return hash & mask;
  }

  set(key, rowId) {
    const h = hashInt(key);
    let dirIdx = this._getDirectoryIndex(h);
    let bucket = this.directory[dirIdx];

    if (!bucket.isFull() || bucket.entries.has(key)) {
      if (!bucket.entries.has(key)) this.size++;
      bucket.put(key, rowId);
      return true;
    }

    // Bucket is full: Split bucket
    if (bucket.localDepth === this.globalDepth) {
      this._doubleDirectory();
    }

    this._splitBucket(dirIdx, bucket);

    // Retry insert
    return this.set(key, rowId);
  }

  _doubleDirectory() {
    const oldSize = 1 << this.globalDepth;
    this.globalDepth++;
    const newSize = 1 << this.globalDepth;

    const newDir = new Array(newSize);
    for (let i = 0; i < oldSize; i++) {
      newDir[i] = this.directory[i];
      newDir[i + oldSize] = this.directory[i]; // Alias old buckets
    }

    this.directory = newDir;
  }

  _splitBucket(dirIdx, oldBucket) {
    const newLocalDepth = oldBucket.localDepth + 1;
    const bucket0 = new HashBucket(newLocalDepth, this.bucketCapacity);
    const bucket1 = new HashBucket(newLocalDepth, this.bucketCapacity);

    // Re-distribute existing entries between bucket0 and bucket1
    const splitBit = 1 << oldBucket.localDepth;

    for (const [k, rowId] of oldBucket.entries.entries()) {
      const h = hashInt(k);
      if ((h & splitBit) === 0) {
        bucket0.put(k, rowId);
      } else {
        bucket1.put(k, rowId);
      }
    }

    // Update directory pointers
    const step = 1 << newLocalDepth;
    const baseIdx = dirIdx & ((1 << oldBucket.localDepth) - 1);

    for (let i = baseIdx; i < this.directory.length; i += step) {
      this.directory[i] = bucket0;
      if (i + (step >> 1) < this.directory.length) {
        this.directory[i + (step >> 1)] = bucket1;
      }
    }
  }

  get(key) {
    const h = hashInt(key);
    const dirIdx = this._getDirectoryIndex(h);
    const bucket = this.directory[dirIdx];
    return bucket.get(key);
  }

  delete(key) {
    const h = hashInt(key);
    const dirIdx = this._getDirectoryIndex(h);
    const bucket = this.directory[dirIdx];
    const deleted = bucket.delete(key);
    if (deleted) this.size--;
    return deleted;
  }

  getSnapshot() {
    const distinctBuckets = new Set(this.directory);
    return {
      globalDepth: this.globalDepth,
      directorySize: this.directory.length,
      bucketCount: distinctBuckets.size,
      totalEntries: this.size
    };
  }
}

module.exports = {
  HashBucket,
  ExtendableHashIndex
};
