/**
 * NEXUSDIST - LSM-Tree MemTable (Memory Table)
 * Active in-memory buffer for writes backed by SkipList.
 * Automatically freezes to Immutable MemTable when capacity threshold is reached.
 */

'use strict';

const { SkipList } = require('./skiplist');
const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

class MemTable {
  constructor(options = {}) {
    this.id = options.id || prefixedId('memtable');
    this.maxBytes = options.maxBytes || 4 * 1024 * 1024; // 4MB default
    this.logger = getLogger(`memtable:${this.id}`);

    this.skipList = new SkipList();
    this.createdAt = Date.now();
    this.isFrozen = false;
  }

  set(key, value) {
    if (this.isFrozen) {
      throw new Error('Cannot write to frozen MemTable');
    }
    const entry = {
      key,
      value,
      deleted: false,
      timestamp: Date.now()
    };
    this.skipList.set(key, entry);
    return this.isFull();
  }

  delete(key) {
    if (this.isFrozen) {
      throw new Error('Cannot write to frozen MemTable');
    }
    const tombstone = {
      key,
      value: null,
      deleted: true,
      timestamp: Date.now()
    };
    this.skipList.set(key, tombstone);
    return this.isFull();
  }

  get(key) {
    return this.skipList.get(key);
  }

  has(key) {
    const entry = this.get(key);
    return entry !== undefined && !entry.deleted;
  }

  range(startKey, endKey, limit = 1000) {
    return this.skipList.range(startKey, endKey, limit).map(i => i.value);
  }

  freeze() {
    this.isFrozen = true;
    return this;
  }

  isFull() {
    return this.skipList.byteSize >= this.maxBytes;
  }

  getSortedEntries() {
    return this.skipList.values();
  }

  get size() {
    return this.skipList.size;
  }

  get byteSize() {
    return this.skipList.byteSize;
  }

  getSnapshot() {
    return {
      id: this.id,
      size: this.size,
      byteSize: this.byteSize,
      isFrozen: this.isFrozen,
      maxBytes: this.maxBytes,
      createdAt: this.createdAt
    };
  }
}

module.exports = MemTable;
