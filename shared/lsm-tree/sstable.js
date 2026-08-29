/**
 * NEXUSDIST - SSTable (Sorted String Table) Disk & In-Memory Representation
 * Stores sorted key-value pairs with sparse block index and Bloom Filter
 * for ultra-fast point lookups and sequential range scans.
 */

'use strict';

const BloomFilter = require('../bloom-filter');
const { prefixedId } = require('../utils/id-generator');

class SSTableBlock {
  constructor(entries = []) {
    this.entries = entries; // Array of { key, value, deleted, timestamp }
  }

  get minKey() {
    return this.entries.length > 0 ? this.entries[0].key : null;
  }

  get maxKey() {
    return this.entries.length > 0 ? this.entries[this.entries.length - 1].key : null;
  }
}

class SSTable {
  constructor(options = {}) {
    this.id = options.id || prefixedId('sstable');
    this.level = options.level || 0;
    this.blockSize = options.blockSize || 64; // entries per block
    this.createdAt = options.createdAt || Date.now();

    this.blocks = [];
    this.sparseIndex = []; // Array of { firstKey, blockIndex }
    this.bloomFilter = new BloomFilter(options.bloomCapacity || 10000, 0.01);

    this.minKey = null;
    this.maxKey = null;
    this.entryCount = 0;
    this.byteSize = 0;

    if (options.sortedEntries && options.sortedEntries.length > 0) {
      this._buildFromEntries(options.sortedEntries);
    }
  }

  _buildFromEntries(sortedEntries) {
    this.entryCount = sortedEntries.length;
    this.minKey = sortedEntries[0].key;
    this.maxKey = sortedEntries[sortedEntries.length - 1].key;

    let currentBlock = [];
    for (let i = 0; i < sortedEntries.length; i++) {
      const entry = sortedEntries[i];
      currentBlock.push(entry);
      this.bloomFilter.add(entry.key);
      this.byteSize += (entry.key.length + (entry.value ? JSON.stringify(entry.value).length : 0) + 16);

      if (currentBlock.length >= this.blockSize || i === sortedEntries.length - 1) {
        const block = new SSTableBlock(currentBlock);
        const blockIdx = this.blocks.length;
        this.blocks.push(block);
        this.sparseIndex.push({ firstKey: block.minKey, blockIndex: blockIdx });
        currentBlock = [];
      }
    }
  }

  get(key) {
    // 1. Key range check
    if (this._compare(key, this.minKey) < 0 || this._compare(key, this.maxKey) > 0) {
      return null;
    }

    // 2. Bloom Filter probe
    if (!this.bloomFilter.contains(key)) {
      return null; // Definitively not in this SSTable
    }

    // 3. Binary search in sparse block index
    let low = 0;
    let high = this.sparseIndex.length - 1;
    let targetBlockIdx = 0;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const cmp = this._compare(this.sparseIndex[mid].firstKey, key);

      if (cmp <= 0) {
        targetBlockIdx = this.sparseIndex[mid].blockIndex;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    // 4. Binary search within target block
    const block = this.blocks[targetBlockIdx];
    if (!block) return null;

    let bLow = 0;
    let bHigh = block.entries.length - 1;

    while (bLow <= bHigh) {
      const bMid = Math.floor((bLow + bHigh) / 2);
      const entry = block.entries[bMid];
      const cmp = this._compare(entry.key, key);

      if (cmp === 0) {
        return entry; // Found entry { key, value, deleted, timestamp }
      } else if (cmp < 0) {
        bLow = bMid + 1;
      } else {
        bHigh = bMid - 1;
      }
    }

    return null;
  }

  range(startKey, endKey, limit = 1000) {
    if (this._compare(startKey, this.maxKey) > 0 || (endKey && this._compare(endKey, this.minKey) < 0)) {
      return [];
    }

    const results = [];
    for (const block of this.blocks) {
      if (this._compare(block.maxKey, startKey) < 0) continue;
      if (endKey && this._compare(block.minKey, endKey) > 0) break;

      for (const entry of block.entries) {
        if (this._compare(entry.key, startKey) < 0) continue;
        if (endKey && this._compare(entry.key, endKey) > 0) break;

        results.push(entry);
        if (results.length >= limit) return results;
      }
    }

    return results;
  }

  getAllEntries() {
    const all = [];
    for (const b of this.blocks) {
      for (const e of b.entries) {
        all.push(e);
      }
    }
    return all;
  }

  _compare(a, b) {
    if (a === b) return 0;
    if (a < b) return -1;
    return 1;
  }

  getSnapshot() {
    return {
      id: this.id,
      level: this.level,
      entryCount: this.entryCount,
      byteSize: this.byteSize,
      minKey: this.minKey,
      maxKey: this.maxKey,
      blockCount: this.blocks.length,
      createdAt: this.createdAt
    };
  }
}

module.exports = {
  SSTableBlock,
  SSTable
};
