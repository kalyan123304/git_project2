/**
 * NEXUSDIST - Probabilistic SkipList In-Memory Index
 * High-performance sorted map with O(log N) expected search, insertion, and deletion.
 * Backs the LSM-Tree MemTable and database index layers.
 */

'use strict';

class SkipListNode {
  constructor(key, value, level) {
    this.key = key;
    this.value = value;
    this.forward = new Array(level).fill(null);
  }
}

class SkipList {
  constructor(options = {}) {
    this.maxLevel = options.maxLevel || 16;
    this.p = options.p || 0.5; // Probability factor for level promotion
    this.level = 1;
    this.header = new SkipListNode(null, null, this.maxLevel);
    this.size = 0;
    this.byteSize = 0;
  }

  _randomLevel() {
    let lvl = 1;
    while (Math.random() < this.p && lvl < this.maxLevel) {
      lvl++;
    }
    return lvl;
  }

  _compare(a, b) {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  }

  set(key, value) {
    const update = new Array(this.maxLevel).fill(null);
    let current = this.header;

    for (let i = this.level - 1; i >= 0; i--) {
      while (current.forward[i] !== null && this._compare(current.forward[i].key, key) < 0) {
        current = current.forward[i];
      }
      update[i] = current;
    }

    current = current.forward[0];

    // If key already exists, overwrite value
    if (current !== null && this._compare(current.key, key) === 0) {
      const oldSize = this._estimateSize(current.key, current.value);
      current.value = value;
      const newSize = this._estimateSize(key, value);
      this.byteSize += (newSize - oldSize);
      return false; // updated
    }

    // Insert new node
    const newLevel = this._randomLevel();
    if (newLevel > this.level) {
      for (let i = this.level; i < newLevel; i++) {
        update[i] = this.header;
      }
      this.level = newLevel;
    }

    const newNode = new SkipListNode(key, value, newLevel);
    for (let i = 0; i < newLevel; i++) {
      newNode.forward[i] = update[i].forward[i];
      update[i].forward[i] = newNode;
    }

    this.size++;
    this.byteSize += this._estimateSize(key, value);
    return true; // inserted
  }

  get(key) {
    let current = this.header;
    for (let i = this.level - 1; i >= 0; i--) {
      while (current.forward[i] !== null && this._compare(current.forward[i].key, key) < 0) {
        current = current.forward[i];
      }
    }

    current = current.forward[0];
    if (current !== null && this._compare(current.key, key) === 0) {
      return current.value;
    }
    return undefined;
  }

  has(key) {
    return this.get(key) !== undefined;
  }

  delete(key) {
    const update = new Array(this.maxLevel).fill(null);
    let current = this.header;

    for (let i = this.level - 1; i >= 0; i--) {
      while (current.forward[i] !== null && this._compare(current.forward[i].key, key) < 0) {
        current = current.forward[i];
      }
      update[i] = current;
    }

    current = current.forward[0];

    if (current !== null && this._compare(current.key, key) === 0) {
      for (let i = 0; i < this.level; i++) {
        if (update[i].forward[i] !== current) break;
        update[i].forward[i] = current.forward[i];
      }

      while (this.level > 1 && this.header.forward[this.level - 1] === null) {
        this.level--;
      }

      this.size--;
      this.byteSize -= this._estimateSize(current.key, current.value);
      return true;
    }

    return false;
  }

  range(startKey, endKey, limit = 1000) {
    const results = [];
    let current = this.header;

    // Fast seek to startKey
    for (let i = this.level - 1; i >= 0; i--) {
      while (current.forward[i] !== null && this._compare(current.forward[i].key, startKey) < 0) {
        current = current.forward[i];
      }
    }

    current = current.forward[0];

    while (current !== null && results.length < limit) {
      if (endKey !== undefined && endKey !== null && this._compare(current.key, endKey) > 0) {
        break;
      }
      results.push({ key: current.key, value: current.value });
      current = current.forward[0];
    }

    return results;
  }

  entries() {
    const results = [];
    let current = this.header.forward[0];
    while (current !== null) {
      results.push([current.key, current.value]);
      current = current.forward[0];
    }
    return results;
  }

  keys() {
    return this.entries().map(e => e[0]);
  }

  values() {
    return this.entries().map(e => e[1]);
  }

  clear() {
    this.level = 1;
    this.header = new SkipListNode(null, null, this.maxLevel);
    this.size = 0;
    this.byteSize = 0;
  }

  _estimateSize(key, value) {
    const kStr = typeof key === 'string' ? key : JSON.stringify(key);
    const vStr = typeof value === 'string' ? value : JSON.stringify(value);
    return (kStr ? kStr.length : 0) + (vStr ? vStr.length : 0) + 32; // Overhead
  }
}

module.exports = {
  SkipListNode,
  SkipList
};
