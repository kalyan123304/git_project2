/**
 * NEXUSDIST - Bitcask Log-Structured Key-Value Storage Engine
 * High-performance append-only storage engine (Riak / Bitcask model).
 * Values are appended sequentially to data files, while an in-memory KeyDir hash table
 * stores (key -> { fileId, valueSize, valuePos, timestamp }) for $O(1)$ single-disk-seek reads.
 */

'use strict';

const crypto = require('crypto');

class KeyDirEntry {
  constructor(fileId, valueSize, valuePos, timestamp) {
    this.fileId = fileId;
    this.valueSize = valueSize;
    this.valuePos = valuePos;
    this.timestamp = timestamp;
  }
}

class BitcaskEngine {
  constructor() {
    this.keyDir = new Map(); // key -> KeyDirEntry
    this.activeDataFile = []; // Array of raw records
    this.currentFileId = 1;
    this.currentOffset = 0;
    this.tombstoneValue = '__BITCASK_TOMBSTONE__';
  }

  put(key, value) {
    const timestamp = Date.now();
    const valString = JSON.stringify(value);
    const valBytes = Buffer.byteLength(valString);

    const record = {
      crc: crypto.createHash('crc32').update(valString).digest('hex'),
      tstamp: timestamp,
      ksz: key.length,
      vsz: valBytes,
      key,
      value
    };

    const recordPos = this.currentOffset;
    this.activeDataFile.push(record);
    this.currentOffset += valBytes + 32; // simulated byte length

    // Update in-memory KeyDir
    this.keyDir.set(key, new KeyDirEntry(this.currentFileId, valBytes, recordPos, timestamp));
    return true;
  }

  get(key) {
    const entry = this.keyDir.get(key);
    if (!entry) return null;

    const record = this.activeDataFile.find(r => r.key === key && r.tstamp === entry.timestamp);
    if (!record || record.value === this.tombstoneValue) return null;

    return record.value;
  }

  delete(key) {
    if (!this.keyDir.has(key)) return false;
    this.put(key, this.tombstoneValue);
    this.keyDir.delete(key);
    return true;
  }

  /**
   * Merge & Compaction: Writes compact data files and generates fast-loading Hint Files
   */
  mergeAndCompact() {
    const compactedData = [];
    const hintFile = [];
    let newOffset = 0;

    for (const [key, entry] of this.keyDir.entries()) {
      const record = this.activeDataFile.find(r => r.key === key && r.tstamp === entry.timestamp);
      if (record && record.value !== this.tombstoneValue) {
        compactedData.push(record);

        // Hint file stores only keys and offsets, no values!
        hintFile.push({
          key,
          fileId: this.currentFileId + 1,
          valueSize: entry.valueSize,
          valuePos: newOffset,
          timestamp: entry.timestamp
        });

        newOffset += entry.valueSize + 32;
      }
    }

    const previousCount = this.activeDataFile.length;
    this.activeDataFile = compactedData;
    this.currentFileId++;
    this.currentOffset = newOffset;

    // Reload KeyDir from Hint File
    this.keyDir.clear();
    for (const h of hintFile) {
      this.keyDir.set(h.key, new KeyDirEntry(h.fileId, h.valueSize, h.valuePos, h.timestamp));
    }

    return {
      previousRecords: previousCount,
      compactedRecords: compactedData.length,
      reclaimedRecords: previousCount - compactedData.length,
      hintEntriesCount: hintFile.length
    };
  }

  getSnapshot() {
    return {
      type: 'BitcaskEngine',
      totalActiveKeys: this.keyDir.size,
      dataFileEntries: this.activeDataFile.length,
      currentFileId: this.currentFileId,
      totalBytes: this.currentOffset
    };
  }
}

module.exports = {
  KeyDirEntry,
  BitcaskEngine
};
