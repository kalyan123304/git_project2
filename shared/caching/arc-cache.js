/**
 * NEXUSDIST - Adaptive Replacement Cache (ARC) Algorithm
 * Self-tuning cache replacement algorithm (Megiddo & Modha - IBM Research).
 * Dynamically balances recency ($L_1$) and frequency ($L_2$) using ghost caches ($B_1$, $B_2$)
 * to achieve superior hit ratios over pure LRU or LFU under changing workloads.
 */

'use strict';

class Node {
  constructor(key, value) {
    this.key = key;
    this.value = value;
    this.prev = null;
    this.next = null;
  }
}

class DoublyLinkedList {
  constructor() {
    this.head = new Node(null, null);
    this.tail = new Node(null, null);
    this.head.next = this.tail;
    this.tail.prev = this.head;
    this.size = 0;
  }

  addFirst(node) {
    node.next = this.head.next;
    node.prev = this.head;
    this.head.next.prev = node;
    this.head.next = node;
    this.size++;
  }

  remove(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
    node.prev = null;
    node.next = null;
    this.size--;
  }

  removeLast() {
    if (this.size === 0) return null;
    const last = this.tail.prev;
    this.remove(last);
    return last;
  }
}

class ARCCache {
  constructor(capacity = 1000) {
    this.c = capacity; // Total cache capacity
    this.p = 0;        // Target size for list T1 (dynamic tuning parameter)

    // Active caches
    this.T1 = new DoublyLinkedList(); // Recent items accessed once
    this.T2 = new DoublyLinkedList(); // Frequent items accessed >= twice

    // Ghost caches (store keys only, no values)
    this.B1 = new DoublyLinkedList(); // Evicted from T1
    this.B2 = new DoublyLinkedList(); // Evicted from T2

    this.map = new Map(); // key -> { node, list: 'T1'|'T2'|'B1'|'B2' }

    this.hits = 0;
    this.misses = 0;
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }

    if (entry.list === 'T1' || entry.list === 'T2') {
      // Cache HIT! Promote to head of T2 (frequency)
      this.hits++;
      const list = entry.list === 'T1' ? this.T1 : this.T2;
      list.remove(entry.node);
      this.T2.addFirst(entry.node);
      entry.list = 'T2';
      return entry.node.value;
    }

    // Key in ghost cache B1 or B2 (not active data)
    this.misses++;
    return null;
  }

  set(key, value) {
    const entry = this.map.get(key);

    // Case 1: Key is already in T1 or T2
    if (entry && (entry.list === 'T1' || entry.list === 'T2')) {
      entry.node.value = value;
      const list = entry.list === 'T1' ? this.T1 : this.T2;
      list.remove(entry.node);
      this.T2.addFirst(entry.node);
      entry.list = 'T2';
      return;
    }

    // Case 2: Key in ghost cache B1 (Adapt p upwards towards recency)
    if (entry && entry.list === 'B1') {
      const delta = this.B1.size >= this.B2.size ? 1 : Math.floor(this.B2.size / this.B1.size) || 1;
      this.p = Math.min(this.c, this.p + delta);
      this._replace(false);

      this.B1.remove(entry.node);
      const newNode = new Node(key, value);
      this.T2.addFirst(newNode);
      this.map.set(key, { node: newNode, list: 'T2' });
      return;
    }

    // Case 3: Key in ghost cache B2 (Adapt p downwards towards frequency)
    if (entry && entry.list === 'B2') {
      const delta = this.B2.size >= this.B1.size ? 1 : Math.floor(this.B1.size / this.B2.size) || 1;
      this.p = Math.max(0, this.p - delta);
      this._replace(true);

      this.B2.remove(entry.node);
      const newNode = new Node(key, value);
      this.T2.addFirst(newNode);
      this.map.set(key, { node: newNode, list: 'T2' });
      return;
    }

    // Case 4: Complete cache miss (not in T1, T2, B1, or B2)
    const l1Size = this.T1.size + this.B1.size;
    if (l1Size === this.c) {
      if (this.T1.size < this.c) {
        const deletedGhost = this.B1.removeLast();
        if (deletedGhost) this.map.delete(deletedGhost.key);
        this._replace(false);
      } else {
        const deletedT1 = this.T1.removeLast();
        if (deletedT1) this.map.delete(deletedT1.key);
      }
    } else if (l1Size < this.c) {
      const totalSize = this.T1.size + this.T2.size + this.B1.size + this.B2.size;
      if (totalSize >= 2 * this.c) {
        const deletedGhost = this.B2.removeLast();
        if (deletedGhost) this.map.delete(deletedGhost.key);
      }
      this._replace(false);
    }

    const newNode = new Node(key, value);
    this.T1.addFirst(newNode);
    this.map.set(key, { node: newNode, list: 'T1' });
  }

  _replace(inB2) {
    if (this.T1.size > 0 && (this.T1.size > this.p || (inB2 && this.T1.size === Math.floor(this.p)))) {
      const node = this.T1.removeLast();
      if (node) {
        const ghost = new Node(node.key, null);
        this.B1.addFirst(ghost);
        this.map.set(node.key, { node: ghost, list: 'B1' });
      }
    } else {
      const node = this.T2.removeLast();
      if (node) {
        const ghost = new Node(node.key, null);
        this.B2.addFirst(ghost);
        this.map.set(node.key, { node: ghost, list: 'B2' });
      }
    }
  }

  getSnapshot() {
    const total = this.hits + this.misses;
    return {
      type: 'AdaptiveReplacementCache',
      capacity: this.c,
      targetT1_p: Math.round(this.p * 10) / 10,
      activeItems: this.T1.size + this.T2.size,
      t1_recency_size: this.T1.size,
      t2_frequency_size: this.T2.size,
      b1_ghost_size: this.B1.size,
      b2_ghost_size: this.B2.size,
      hits: this.hits,
      misses: this.misses,
      hitRatio: total > 0 ? ((this.hits / total) * 100).toFixed(1) + '%' : '0%'
    };
  }
}

module.exports = ARCCache;
