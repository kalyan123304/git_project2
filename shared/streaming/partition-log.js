/**
 * NEXUSDIST - Append-Only Partition Commit Log
 * High-performance append-only distributed commit log segment with monotonic offset
 * indexing, time-based indexes, and High Watermark (HW) / Log End Offset (LEO) tracking.
 */

'use strict';

const { prefixedId } = require('../utils/id-generator');

class LogRecord {
  constructor(offset, key, value, headers = {}, timestamp = Date.now()) {
    this.offset = offset; // Monotonic 64-bit integer index
    this.key = key;
    this.value = value;
    this.headers = headers;
    this.timestamp = timestamp;
    this.sizeBytes = this._calculateSize();
  }

  _calculateSize() {
    const kLen = this.key ? String(this.key).length : 0;
    const vLen = this.value ? JSON.stringify(this.value).length : 0;
    return kLen + vLen + 32;
  }
}

class PartitionLog {
  constructor(topic, partitionId, options = {}) {
    this.topic = topic;
    this.partitionId = partitionId;
    this.maxSegmentBytes = options.maxSegmentBytes || 10 * 1024 * 1024; // 10MB default
    this.retentionMs = options.retentionMs || 7 * 24 * 60 * 60 * 1000; // 7 days

    this.records = [];        // Array of LogRecord
    this.offsetIndex = [];    // Sparse index: Array of { offset, position }
    this.timeIndex = [];      // Sparse index: Array of { timestamp, offset }

    this.baseOffset = 0;
    this.nextOffset = 0;      // Log End Offset (LEO)
    this.highWatermark = 0;   // High Watermark (HW): committed offset visible to consumers
  }

  /**
   * Append a record to the log
   */
  append(key, value, headers = {}) {
    const offset = this.nextOffset;
    const record = new LogRecord(offset, key, value, headers, Date.now());

    this.records.push(record);

    // Update sparse indexes every 10 records
    if (this.records.length % 10 === 0 || this.records.length === 1) {
      this.offsetIndex.push({ offset, position: this.records.length - 1 });
      this.timeIndex.push({ timestamp: record.timestamp, offset });
    }

    this.nextOffset++;
    return record;
  }

  /**
   * Read records from a starting offset up to maxRecords
   */
  read(startOffset, maxRecords = 100, readCommittedOnly = true) {
    const maxAllowedOffset = readCommittedOnly ? this.highWatermark : this.nextOffset;
    if (startOffset >= maxAllowedOffset || this.records.length === 0) {
      return [];
    }

    // Binary search in sparse offsetIndex
    let targetIdx = 0;
    if (startOffset > this.baseOffset) {
      let low = 0;
      let high = this.offsetIndex.length - 1;

      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        if (this.offsetIndex[mid].offset <= startOffset) {
          targetIdx = this.offsetIndex[mid].position;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
    }

    // Scan forward from targetIdx
    const results = [];
    for (let i = targetIdx; i < this.records.length; i++) {
      const record = this.records[i];
      if (record.offset >= startOffset) {
        if (record.offset >= maxAllowedOffset) break;
        results.push(record);
        if (results.length >= maxRecords) break;
      }
    }

    return results;
  }

  /**
   * Find offset by timestamp
   */
  findOffsetByTimestamp(timestamp) {
    if (this.timeIndex.length === 0) return this.baseOffset;
    for (let i = this.timeIndex.length - 1; i >= 0; i--) {
      if (this.timeIndex[i].timestamp <= timestamp) {
        return this.timeIndex[i].offset;
      }
    }
    return this.baseOffset;
  }

  updateHighWatermark(hw) {
    this.highWatermark = Math.min(Math.max(this.highWatermark, hw), this.nextOffset);
    return this.highWatermark;
  }

  get leo() {
    return this.nextOffset;
  }

  get hw() {
    return this.highWatermark;
  }

  get length() {
    return this.records.length;
  }

  getSnapshot() {
    return {
      topic: this.topic,
      partitionId: this.partitionId,
      baseOffset: this.baseOffset,
      leo: this.nextOffset,
      highWatermark: this.highWatermark,
      recordCount: this.records.length,
      firstRecordTimestamp: this.records.length > 0 ? this.records[0].timestamp : null,
      lastRecordTimestamp: this.records.length > 0 ? this.records[this.records.length - 1].timestamp : null
    };
  }
}

module.exports = {
  LogRecord,
  PartitionLog
};
