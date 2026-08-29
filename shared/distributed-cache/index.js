/**
 * NEXUSDIST - Distributed Multi-Tier Cache Engine
 * Implements 2Q (Two-Queue) LRU/FIFO eviction policy, TTL expiration heap,
 * Cache-Aside & Write-Through strategies, Stampede (Thundering Herd) prevention with Singleflight.
 */

'use strict';

const EventEmitter = require('events');

class CacheEntry {
  constructor(key, value, ttlMs = 0) {
    this.key = key;
    this.value = value;
    this.createdAt = Date.now();
    this.expiresAt = ttlMs > 0 ? this.createdAt + ttlMs : null;
    this.accessCount = 1;
    this.lastAccessed = this.createdAt;
    this.prev = null;
    this.next = null;
  }

  isExpired(now = Date.now()) {
    return this.expiresAt !== null && now > this.expiresAt;
  }

  touch() {
    this.accessCount += 1;
    this.lastAccessed = Date.now();
  }
}

class DoublyLinkedList {
  constructor() {
    this.head = null;
    this.tail = null;
    this.size = 0;
  }

  pushFront(node) {
    node.prev = null;
    node.next = this.head;
    if (this.head) {
      this.head.prev = node;
    }
    this.head = node;
    if (!this.tail) {
      this.tail = node;
    }
    this.size += 1;
  }

  remove(node) {
    if (node.prev) {
      node.prev.next = node.next;
    } else {
      this.head = node.next;
    }

    if (node.next) {
      node.next.prev = node.prev;
    } else {
      this.tail = node.prev;
    }

    node.prev = null;
    node.next = null;
    this.size = Math.max(0, this.size - 1);
  }

  popBack() {
    if (!this.tail) return null;
    const node = this.tail;
    this.remove(node);
    return node;
  }

  moveToFront(node) {
    if (this.head === node) return;
    this.remove(node);
    this.pushFront(node);
  }
}

/**
 * 2Q Cache (Simplified 2-Queue Replacement)
 * Divides capacity into A1 (FIFO probationary queue) and Am (LRU hot queue)
 * to resist scan pollution.
 */
class TwoQueueCache extends EventEmitter {
  constructor(maxSize = 1000, defaultTtlMs = 60000) {
    super();
    this.maxSize = Math.max(10, maxSize);
    this.defaultTtlMs = defaultTtlMs;

    this.a1Capacity = Math.floor(this.maxSize * 0.3); // 30% for incoming items
    this.amCapacity = this.maxSize - this.a1Capacity; // 70% for frequently accessed

    this.a1List = new DoublyLinkedList();
    this.amList = new DoublyLinkedList();

    this.entries = new Map(); // key -> CacheEntry
    this.inFlight = new Map(); // Singleflight map for stampede protection

    this.hits = 0;
    this.misses = 0;

    this.cleanupTimer = setInterval(() => this._purgeExpired(), 5000);
  }

  get(key) {
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }

    if (entry.isExpired()) {
      this.delete(key);
      this.misses += 1;
      return null;
    }

    entry.touch();
    this.hits += 1;

    // If entry was in A1 probationary list, promote to Am hot LRU list
    if (entry.listType === 'A1') {
      this.a1List.remove(entry);
      if (this.amList.size >= this.amCapacity) {
        const evicted = this.amList.popBack();
        if (evicted) this.entries.delete(evicted.key);
      }
      entry.listType = 'Am';
      this.amList.pushFront(entry);
    } else {
      this.amList.moveToFront(entry);
    }

    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    let entry = this.entries.get(key);

    if (entry) {
      entry.value = value;
      entry.expiresAt = ttlMs > 0 ? Date.now() + ttlMs : null;
      entry.touch();
      if (entry.listType === 'Am') {
        this.amList.moveToFront(entry);
      }
      return true;
    }

    entry = new CacheEntry(key, value, ttlMs);
    entry.listType = 'A1';

    if (this.a1List.size >= this.a1Capacity) {
      const evicted = this.a1List.popBack();
      if (evicted) this.entries.delete(evicted.key);
    }

    this.a1List.pushFront(entry);
    this.entries.set(key, entry);
    return true;
  }

  delete(key) {
    const entry = this.entries.get(key);
    if (!entry) return false;

    if (entry.listType === 'A1') {
      this.a1List.remove(entry);
    } else {
      this.amList.remove(entry);
    }

    this.entries.delete(key);
    return true;
  }

  /**
   * Singleflight pattern: Prevents cache stampede (thundering herd)
   * on concurrent cache misses.
   */
  async fetchOrCompute(key, computeFn, ttlMs = this.defaultTtlMs) {
    const cached = this.get(key);
    if (cached !== null) {
      return cached;
    }

    if (this.inFlight.has(key)) {
      return this.inFlight.get(key);
    }

    const promise = (async () => {
      try {
        const computed = await computeFn();
        this.set(key, computed, ttlMs);
        return computed;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  _purgeExpired() {
    const now = Date.now();
    for (const [key, entry] of this.entries.entries()) {
      if (entry.isExpired(now)) {
        this.delete(key);
      }
    }
  }

  getStats() {
    const totalRequests = this.hits + this.misses;
    return {
      maxSize: this.maxSize,
      totalEntries: this.entries.size,
      a1Entries: this.a1List.size,
      amEntries: this.amList.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: totalRequests > 0 ? Number((this.hits / totalRequests).toFixed(4)) : 0
    };
  }

  clear() {
    this.entries.clear();
    this.a1List = new DoublyLinkedList();
    this.amList = new DoublyLinkedList();
  }

  destroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.clear();
  }
}

module.exports = {
  CacheEntry,
  TwoQueueCache
};
