/**
 * NEXUSDIST - Centralized Structured Log Aggregation Engine
 * High-performance JSON logger with search indexes, time-series ring buffers,
 * multi-dimensional facets (level, service, traceId, statusCode), and rotation.
 */

'use strict';

const { prefixedId } = require('../utils/id-generator');

const LogLevel = {
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40,
  CRITICAL: 50
};

const LogLevelNames = {
  10: 'DEBUG',
  20: 'INFO',
  30: 'WARN',
  40: 'ERROR',
  50: 'CRITICAL'
};

class LogEntry {
  constructor(options = {}) {
    this.id = options.id || prefixedId('log');
    this.timestamp = options.timestamp || new Date().toISOString();
    this.level = (options.level || 'INFO').toUpperCase();
    this.levelValue = LogLevel[this.level] || 20;
    this.service = options.service || 'system';
    this.message = options.message || '';
    this.traceId = options.traceId || null;
    this.spanId = options.spanId || null;
    this.correlationId = options.correlationId || null;
    this.context = options.context || {};
    this.error = options.error || null;
  }
}

class CentralizedLogStore {
  constructor(options = {}) {
    this.maxCapacity = options.maxCapacity || 50000;
    this.logs = []; // Ring buffer of LogEntry

    // Inverted Indexes for instant search
    this.serviceIndex = new Map();  // service -> Set(logId)
    this.levelIndex = new Map();    // level -> Set(logId)
    this.traceIndex = new Map();    // traceId -> Set(logId)
    this.logMap = new Map();        // logId -> LogEntry
  }

  append(entryData) {
    const entry = entryData instanceof LogEntry ? entryData : new LogEntry(entryData);

    if (this.logs.length >= this.maxCapacity) {
      const evicted = this.logs.shift();
      this._removeFromIndexes(evicted);
    }

    this.logs.push(entry);
    this.logMap.set(entry.id, entry);
    this._addToIndexes(entry);

    return entry;
  }

  _addToIndexes(entry) {
    // Service Index
    if (!this.serviceIndex.has(entry.service)) {
      this.serviceIndex.set(entry.service, new Set());
    }
    this.serviceIndex.get(entry.service).add(entry.id);

    // Level Index
    if (!this.levelIndex.has(entry.level)) {
      this.levelIndex.set(entry.level, new Set());
    }
    this.levelIndex.get(entry.level).add(entry.id);

    // Trace Index
    if (entry.traceId) {
      if (!this.traceIndex.has(entry.traceId)) {
        this.traceIndex.set(entry.traceId, new Set());
      }
      this.traceIndex.get(entry.traceId).add(entry.id);
    }
  }

  _removeFromIndexes(entry) {
    this.logMap.delete(entry.id);
    if (this.serviceIndex.has(entry.service)) {
      this.serviceIndex.get(entry.service).delete(entry.id);
    }
    if (this.levelIndex.has(entry.level)) {
      this.levelIndex.get(entry.level).delete(entry.id);
    }
    if (entry.traceId && this.traceIndex.has(entry.traceId)) {
      this.traceIndex.get(entry.traceId).delete(entry.id);
    }
  }

  query(filter = {}) {
    const {
      service,
      level,
      traceId,
      search,
      startTime,
      endTime,
      limit = 100,
      offset = 0
    } = filter;

    let candidateIds = null;

    if (service && this.serviceIndex.has(service)) {
      candidateIds = new Set(this.serviceIndex.get(service));
    }

    if (level && this.levelIndex.has(level)) {
      const levelSet = this.levelIndex.get(level);
      candidateIds = candidateIds ? this._intersect(candidateIds, levelSet) : new Set(levelSet);
    }

    if (traceId && this.traceIndex.has(traceId)) {
      const traceSet = this.traceIndex.get(traceId);
      candidateIds = candidateIds ? this._intersect(candidateIds, traceSet) : new Set(traceSet);
    }

    let sourceList;
    if (candidateIds !== null) {
      sourceList = Array.from(candidateIds).map(id => this.logMap.get(id)).filter(Boolean);
    } else {
      sourceList = this.logs;
    }

    const searchLower = search ? search.toLowerCase() : null;
    const startMs = startTime ? new Date(startTime).getTime() : null;
    const endMs = endTime ? new Date(endTime).getTime() : null;

    const filtered = sourceList.filter(entry => {
      if (searchLower) {
        const inMsg = entry.message.toLowerCase().includes(searchLower);
        const inCtx = JSON.stringify(entry.context).toLowerCase().includes(searchLower);
        if (!inMsg && !inCtx) return false;
      }

      if (startMs || endMs) {
        const entryMs = new Date(entry.timestamp).getTime();
        if (startMs && entryMs < startMs) return false;
        if (endMs && entryMs > endMs) return false;
      }

      return true;
    });

    // Newest first
    filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const total = filtered.length;
    const paginated = filtered.slice(offset, offset + limit);

    return {
      total,
      limit,
      offset,
      logs: paginated,
      facets: this.getFacets()
    };
  }

  getFacets() {
    const services = {};
    for (const [svc, set] of this.serviceIndex.entries()) {
      services[svc] = set.size;
    }

    const levels = {};
    for (const [lvl, set] of this.levelIndex.entries()) {
      levels[lvl] = set.size;
    }

    return { services, levels, totalLogs: this.logs.length };
  }

  _intersect(setA, setB) {
    const result = new Set();
    for (const elem of setA) {
      if (setB.has(elem)) result.add(elem);
    }
    return result;
  }
}

module.exports = {
  LogLevel,
  LogLevelNames,
  LogEntry,
  CentralizedLogStore
};
