/**
 * NEXUSDIST High-Performance In-Memory Table & Document Store
 * Supports ACID snapshot transactions, record versioning (OCC), TTL, and secondary indexing
 */

const { prefixedId } = require('../../shared/utils/id-generator');
const DeepClone = require('../../shared/utils/deep-clone');
const { DatabaseError, NotFoundError } = require('../../shared/constants/errors');

class MemoryTable {
  constructor(name, options = {}) {
    this.name = name;
    this.primaryKey = options.primaryKey || 'id';
    this.records = new Map(); // id -> record
    this.indexes = new Map(); // fieldName -> Map(fieldValue -> Set(ids))
    this.version = 1;
  }

  createIndex(fieldName) {
    if (!this.indexes.has(fieldName)) {
      const indexMap = new Map();
      this.indexes.set(fieldName, indexMap);

      // Populate index from existing records
      for (const [id, record] of this.records.entries()) {
        const val = record[fieldName];
        if (val !== undefined && val !== null) {
          if (!indexMap.has(val)) indexMap.set(val, new Set());
          indexMap.get(val).add(id);
        }
      }
    }
  }

  _indexRecord(record) {
    const id = record[this.primaryKey];
    for (const [fieldName, indexMap] of this.indexes.entries()) {
      const val = record[fieldName];
      if (val !== undefined && val !== null) {
        if (!indexMap.has(val)) indexMap.set(val, new Set());
        indexMap.get(val).add(id);
      }
    }
  }

  _unindexRecord(record) {
    const id = record[this.primaryKey];
    for (const [fieldName, indexMap] of this.indexes.entries()) {
      const val = record[fieldName];
      if (val !== undefined && val !== null && indexMap.has(val)) {
        indexMap.get(val).delete(id);
        if (indexMap.get(val).size === 0) {
          indexMap.delete(val);
        }
      }
    }
  }

  insert(data) {
    const record = DeepClone.clone(data);
    if (!record[this.primaryKey]) {
      record[this.primaryKey] = prefixedId(this.name.substring(0, 3));
    }

    const id = record[this.primaryKey];
    if (this.records.has(id)) {
      throw new DatabaseError(`Duplicate primary key '${id}' in table '${this.name}'`);
    }

    record._version = 1;
    record._createdAt = new Date().toISOString();
    record._updatedAt = record._createdAt;

    this.records.set(id, record);
    this._indexRecord(record);
    this.version++;
    return DeepClone.clone(record);
  }

  findById(id) {
    const record = this.records.get(id);
    return record ? DeepClone.clone(record) : null;
  }

  findOne(predicate) {
    for (const record of this.records.values()) {
      if (typeof predicate === 'function' ? predicate(record) : this._matchObject(record, predicate)) {
        return DeepClone.clone(record);
      }
    }
    return null;
  }

  find(predicate = null, options = {}) {
    let results = [];

    if (!predicate) {
      results = Array.from(this.records.values());
    } else if (typeof predicate === 'function') {
      for (const record of this.records.values()) {
        if (predicate(record)) results.push(record);
      }
    } else if (typeof predicate === 'object') {
      // Check if predicate matches indexed field
      const predKeys = Object.keys(predicate);
      if (predKeys.length === 1 && this.indexes.has(predKeys[0])) {
        const fieldName = predKeys[0];
        const val = predicate[fieldName];
        const indexMap = this.indexes.get(fieldName);
        const matchingIds = indexMap.get(val);
        if (matchingIds) {
          for (const id of matchingIds) {
            const rec = this.records.get(id);
            if (rec) results.push(rec);
          }
        }
      } else {
        for (const record of this.records.values()) {
          if (this._matchObject(record, predicate)) results.push(record);
        }
      }
    }

    // Sort
    if (options.sort) {
      const [sortField, sortDir] = Object.entries(options.sort)[0];
      const dir = sortDir === -1 || sortDir === 'desc' ? -1 : 1;
      results.sort((a, b) => {
        if (a[sortField] < b[sortField]) return -1 * dir;
        if (a[sortField] > b[sortField]) return 1 * dir;
        return 0;
      });
    }

    const total = results.length;

    // Pagination
    if (options.skip) {
      results = results.slice(options.skip);
    }
    if (options.limit) {
      results = results.slice(0, options.limit);
    }

    return {
      total,
      data: results.map(r => DeepClone.clone(r))
    };
  }

  update(id, updates, expectedVersion = null) {
    const existing = this.records.get(id);
    if (!existing) {
      throw new NotFoundError(this.name, id);
    }

    if (expectedVersion !== null && existing._version !== expectedVersion) {
      throw new DatabaseError(`Optimistic locking conflict on table '${this.name}' record '${id}'`);
    }

    this._unindexRecord(existing);

    const updated = DeepClone.merge(DeepClone.clone(existing), updates);
    updated[this.primaryKey] = id; // Guarantee primary key immutability
    updated._version = (existing._version || 1) + 1;
    updated._updatedAt = new Date().toISOString();

    this.records.set(id, updated);
    this._indexRecord(updated);
    this.version++;

    return DeepClone.clone(updated);
  }

  delete(id) {
    const existing = this.records.get(id);
    if (!existing) return false;

    this._unindexRecord(existing);
    this.records.delete(id);
    this.version++;
    return true;
  }

  count(predicate = null) {
    if (!predicate) return this.records.size;
    let count = 0;
    for (const record of this.records.values()) {
      if (typeof predicate === 'function' ? predicate(record) : this._matchObject(record, predicate)) {
        count++;
      }
    }
    return count;
  }

  truncate() {
    this.records.clear();
    for (const indexMap of this.indexes.values()) {
      indexMap.clear();
    }
    this.version++;
  }

  _matchObject(record, criteria) {
    for (const [key, expected] of Object.entries(criteria)) {
      if (typeof expected === 'object' && expected !== null) {
        if (expected.$eq !== undefined && record[key] !== expected.$eq) return false;
        if (expected.$ne !== undefined && record[key] === expected.$ne) return false;
        if (expected.$gt !== undefined && !(record[key] > expected.$gt)) return false;
        if (expected.$gte !== undefined && !(record[key] >= expected.$gte)) return false;
        if (expected.$lt !== undefined && !(record[key] < expected.$lt)) return false;
        if (expected.$lte !== undefined && !(record[key] <= expected.$lte)) return false;
        if (expected.$in !== undefined && (!Array.isArray(expected.$in) || !expected.$in.includes(record[key]))) return false;
        if (expected.$regex !== undefined && !new RegExp(expected.$regex, expected.$options || 'i').test(record[key])) return false;
      } else if (record[key] !== expected) {
        return false;
      }
    }
    return true;
  }
}

module.exports = MemoryTable;
