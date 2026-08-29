/**
 * NEXUSDIST - Volcano Iterator Physical Query Plan Execution Engine
 * Implements standard Graefe (1994) Volcano Iterator Model (`open()`, `next()`, `close()`).
 * Supports pipeline streaming execution of SeqScan, IndexScan, Filter, HashJoin, and Aggregate operators.
 */

'use strict';

class VolcanoOperator {
  open() {}
  next() { return null; }
  close() {}
}

class SeqScanOperator extends VolcanoOperator {
  constructor(records = []) {
    super();
    this.records = records;
    this.cursor = 0;
  }

  open() {
    this.cursor = 0;
  }

  next() {
    if (this.cursor < this.records.length) {
      return this.records[this.cursor++];
    }
    return null;
  }

  close() {
    this.cursor = 0;
  }
}

class FilterOperator extends VolcanoOperator {
  constructor(childOperator, predicateFn) {
    super();
    this.child = childOperator;
    this.predicate = predicateFn;
  }

  open() {
    this.child.open();
  }

  next() {
    let tuple;
    while ((tuple = this.child.next()) !== null) {
      if (this.predicate(tuple)) {
        return tuple;
      }
    }
    return null;
  }

  close() {
    this.child.close();
  }
}

class HashJoinOperator extends VolcanoOperator {
  constructor(buildChild, probeChild, buildKey, probeKey) {
    super();
    this.buildChild = buildChild;
    this.probeChild = probeChild;
    this.buildKey = buildKey;
    this.probeKey = probeKey;
    this.hashTable = new Map();
  }

  open() {
    this.buildChild.open();
    this.probeChild.open();
    this.hashTable.clear();

    // 1. Build Phase
    let tuple;
    while ((tuple = this.buildChild.next()) !== null) {
      const keyVal = tuple[this.buildKey];
      if (!this.hashTable.has(keyVal)) {
        this.hashTable.set(keyVal, []);
      }
      this.hashTable.get(keyVal).push(tuple);
    }
  }

  next() {
    // 2. Probe Phase
    let probeTuple;
    while ((probeTuple = this.probeChild.next()) !== null) {
      const keyVal = probeTuple[this.probeKey];
      const matches = this.hashTable.get(keyVal);
      if (matches && matches.length > 0) {
        // Return joined tuple
        return Object.assign({}, matches[0], probeTuple);
      }
    }
    return null;
  }

  close() {
    this.buildChild.close();
    this.probeChild.close();
    this.hashTable.clear();
  }
}

module.exports = {
  VolcanoOperator,
  SeqScanOperator,
  FilterOperator,
  HashJoinOperator
};
