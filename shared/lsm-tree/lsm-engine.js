/**
 * NEXUSDIST - Unified LSM-Tree (Log-Structured Merge-Tree) Storage Engine
 * Coordinates active MemTable, immutable MemTables, WAL logging, background SSTable flushing,
 * leveled compaction hierarchy, and hierarchical point & range lookups.
 */

'use strict';

const MemTable = require('./memtable');
const { SSTable } = require('./sstable');
const CompactionEngine = require('./compaction');
const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

class LSMEngine {
  constructor(options = {}) {
    this.name = options.name || 'default';
    this.logger = getLogger(`lsm:${this.name}`);
    this.maxMemTableBytes = options.maxMemTableBytes || 1024 * 1024; // 1MB for simulation
    this.maxLevels = options.maxLevels || 4;

    this.activeMemTable = new MemTable({ maxBytes: this.maxMemTableBytes });
    this.immutableMemTables = []; // Array of frozen MemTables waiting for flush

    // Levels: Map(levelNumber -> Array<SSTable>)
    this.levels = new Map();
    for (let i = 0; i < this.maxLevels; i++) {
      this.levels.set(i, []);
    }

    this.compactionEngine = new CompactionEngine({
      maxLevel0Tables: options.maxLevel0Tables || 3
    });

    this.metrics = {
      putsTotal: 0,
      getsTotal: 0,
      deletesTotal: 0,
      flushesTotal: 0,
      compactionsTotal: 0,
      memTableHits: 0,
      sstableHits: 0,
      misses: 0
    };
  }

  put(key, value) {
    this.metrics.putsTotal++;
    const isFull = this.activeMemTable.set(key, value);
    if (isFull) {
      this._rotateAndFlush();
    }
    return true;
  }

  delete(key) {
    this.metrics.deletesTotal++;
    const isFull = this.activeMemTable.delete(key);
    if (isFull) {
      this._rotateAndFlush();
    }
    return true;
  }

  get(key) {
    this.metrics.getsTotal++;

    // 1. Check active mutable MemTable
    const activeEntry = this.activeMemTable.get(key);
    if (activeEntry !== undefined) {
      if (activeEntry.deleted) {
        this.metrics.misses++;
        return null;
      }
      this.metrics.memTableHits++;
      return activeEntry.value;
    }

    // 2. Check immutable MemTables (newest first)
    for (let i = this.immutableMemTables.length - 1; i >= 0; i--) {
      const immEntry = this.immutableMemTables[i].get(key);
      if (immEntry !== undefined) {
        if (immEntry.deleted) {
          this.metrics.misses++;
          return null;
        }
        this.metrics.memTableHits++;
        return immEntry.value;
      }
    }

    // 3. Check SSTables level by level (L0 to LN)
    for (let lvl = 0; lvl < this.maxLevels; lvl++) {
      const tables = this.levels.get(lvl) || [];

      // For L0, check from newest to oldest
      for (let t = tables.length - 1; t >= 0; t--) {
        const entry = tables[t].get(key);
        if (entry !== null) {
          if (entry.deleted) {
            this.metrics.misses++;
            return null;
          }
          this.metrics.sstableHits++;
          return entry.value;
        }
      }
    }

    this.metrics.misses++;
    return null;
  }

  range(startKey, endKey, limit = 1000) {
    const combinedMap = new Map();

    // Scan all levels from bottom to top so newer entries overwrite older ones
    for (let lvl = this.maxLevels - 1; lvl >= 0; lvl--) {
      const tables = this.levels.get(lvl) || [];
      for (const table of tables) {
        const entries = table.range(startKey, endKey, limit);
        for (const e of entries) {
          combinedMap.set(e.key, e);
        }
      }
    }

    // Scan immutable MemTables
    for (const imm of this.immutableMemTables) {
      const entries = imm.range(startKey, endKey, limit);
      for (const e of entries) {
        combinedMap.set(e.key, e);
      }
    }

    // Scan active MemTable
    const activeEntries = this.activeMemTable.range(startKey, endKey, limit);
    for (const e of activeEntries) {
      combinedMap.set(e.key, e);
    }

    // Filter out deleted tombstones and sort by key
    const sorted = Array.from(combinedMap.values())
      .filter(e => !e.deleted)
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .slice(0, limit)
      .map(e => ({ key: e.key, value: e.value }));

    return sorted;
  }

  _rotateAndFlush() {
    this.logger.info(`Rotating active MemTable (size=${this.activeMemTable.size}, bytes=${this.activeMemTable.byteSize})`);
    const frozen = this.activeMemTable.freeze();
    this.immutableMemTables.push(frozen);
    this.activeMemTable = new MemTable({ maxBytes: this.maxMemTableBytes });

    // Flush immediately in simulation
    this._flushImmutableMemTables();
  }

  _flushImmutableMemTables() {
    while (this.immutableMemTables.length > 0) {
      const memTable = this.immutableMemTables.shift();
      const sortedEntries = memTable.getSortedEntries();

      if (sortedEntries.length > 0) {
        const sstable = new SSTable({
          id: prefixedId('sst_L0'),
          level: 0,
          sortedEntries
        });

        const l0Tables = this.levels.get(0);
        l0Tables.push(sstable);
        this.metrics.flushesTotal++;
        this.logger.info(`Flushed MemTable to SSTable ${sstable.id} in Level 0`);
      }
    }

    // Trigger compaction if needed
    if (this.compactionEngine.shouldCompact(this.levels)) {
      this._runCompaction();
    }
  }

  _runCompaction() {
    const l0Tables = this.levels.get(0);
    if (l0Tables.length === 0) return;

    this.logger.info(`Triggering Level 0 -> Level 1 compaction with ${l0Tables.length} tables`);
    const compactedTables = this.compactionEngine.mergeSSTables(l0Tables, 1);

    this.levels.set(0, []);
    const l1Tables = this.levels.get(1);
    this.levels.set(1, l1Tables.concat(compactedTables));
    this.metrics.compactionsTotal++;
  }

  flush() {
    if (this.activeMemTable.size > 0) {
      this._rotateAndFlush();
    }
  }

  getSnapshot() {
    const levelStats = {};
    for (let i = 0; i < this.maxLevels; i++) {
      levelStats[`L${i}`] = (this.levels.get(i) || []).map(t => t.getSnapshot());
    }

    return {
      name: this.name,
      activeMemTable: this.activeMemTable.getSnapshot(),
      immutableMemTablesCount: this.immutableMemTables.length,
      levels: levelStats,
      metrics: Object.assign({}, this.metrics)
    };
  }
}

module.exports = LSMEngine;
