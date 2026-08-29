/**
 * NEXUSDIST - Concurrent SkipList MemTable
 * In-memory sorted write buffer for LSM-Tree storage engines (LevelDB / RocksDB model).
 * Uses multi-level probabilistic linked lists for $O(\log N)$ search, insert, and range scans
 * without requiring tree rebalancing locks.
 */

'use strict';

class SkipListNode {
  constructor(key, value, height = 1) {
    this.key = key;
    this.value = value;
    this.forward = new Array(height).fill(null);
  }
}

class SkipListMemTable {
  constructor(maxHeight = 12, p = 0.5) {
    this.maxHeight = maxHeight;
    this.p = p;
    this.head = new SkipListNode(null, null, maxHeight);
    this.currentHeight = 1;
    this.size = 0;
  }

  _randomHeight() {
    let height = 1;
    while (Math.random() < this.p && height < this.maxHeight) {
      height++;
    }
    return height;
  }

  insert(key, value) {
    const update = new Array(this.maxHeight).fill(null);
    let cur = this.head;

    // Find insertion position from highest level down
    for (let i = this.currentHeight - 1; i >= 0; i--) {
      while (cur.forward[i] !== null && cur.forward[i].key < key) {
        cur = cur.forward[i];
      }
      update[i] = cur;
    }

    cur = cur.forward[0];

    // If key already exists, update value
    if (cur !== null && cur.key === key) {
      cur.value = value;
      return false;
    }

    // Insert new node
    const height = this._randomHeight();
    if (height > this.currentHeight) {
      for (let i = this.currentHeight; i < height; i++) {
        update[i] = this.head;
      }
      this.currentHeight = height;
    }

    const newNode = new SkipListNode(key, value, height);
    for (let i = 0; i < height; i++) {
      newNode.forward[i] = update[i].forward[i];
      update[i].forward[i] = newNode;
    }

    this.size++;
    return true;
  }

  get(key) {
    let cur = this.head;
    for (let i = this.currentHeight - 1; i >= 0; i--) {
      while (cur.forward[i] !== null && cur.forward[i].key < key) {
        cur = cur.forward[i];
      }
    }

    cur = cur.forward[0];
    if (cur !== null && cur.key === key) {
      return cur.value;
    }
    return null;
  }

  /**
   * Fast Range Scan from minKey to maxKey
   */
  range(minKey, maxKey) {
    const results = [];
    let cur = this.head;

    for (let i = this.currentHeight - 1; i >= 0; i--) {
      while (cur.forward[i] !== null && cur.forward[i].key < minKey) {
        cur = cur.forward[i];
      }
    }

    cur = cur.forward[0];
    while (cur !== null && (maxKey === null || cur.key <= maxKey)) {
      results.push({ key: cur.key, value: cur.value });
      cur = cur.forward[0];
    }

    return results;
  }

  getSnapshot() {
    return {
      type: 'SkipListMemTable',
      totalEntries: this.size,
      currentHeight: this.currentHeight,
      maxHeight: this.maxHeight
    };
  }
}

module.exports = {
  SkipListNode,
  SkipListMemTable
};
