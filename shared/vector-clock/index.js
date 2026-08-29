/**
 * NEXUSDIST - Vector Clock and Distributed Causality Engine
 * Provides Lamport Timestamps, Vector Clocks, Version Vectors, and Causality Relations.
 */

'use strict';

class LamportClock {
  constructor(nodeId = 'node-1', initialTime = 0) {
    this.nodeId = nodeId;
    this.time = initialTime;
  }

  tick() {
    this.time += 1;
    return this.time;
  }

  send() {
    this.tick();
    return {
      nodeId: this.nodeId,
      time: this.time
    };
  }

  receive(receivedTime) {
    this.time = Math.max(this.time, receivedTime) + 1;
    return this.time;
  }

  getTime() {
    return this.time;
  }

  setNodeId(nodeId) {
    this.nodeId = nodeId;
  }
}

class VectorClock {
  constructor(nodeId, initialClock = {}) {
    if (!nodeId) {
      throw new Error('VectorClock requires a valid nodeId');
    }
    this.nodeId = nodeId;
    this.clock = new Map();

    if (initialClock instanceof Map) {
      for (const [k, v] of initialClock.entries()) {
        this.clock.set(k, Number(v) || 0);
      }
    } else if (typeof initialClock === 'object' && initialClock !== null) {
      for (const [k, v] of Object.entries(initialClock)) {
        this.clock.set(k, Number(v) || 0);
      }
    }

    if (!this.clock.has(this.nodeId)) {
      this.clock.set(this.nodeId, 0);
    }
  }

  tick() {
    const current = this.clock.get(this.nodeId) || 0;
    const next = current + 1;
    this.clock.set(this.nodeId, next);
    return this.toJSON();
  }

  increment(nodeId = this.nodeId) {
    const current = this.clock.get(nodeId) || 0;
    this.clock.set(nodeId, current + 1);
    return this;
  }

  get(nodeId) {
    return this.clock.get(nodeId) || 0;
  }

  set(nodeId, time) {
    this.clock.set(nodeId, Math.max(0, Number(time) || 0));
    return this;
  }

  update(otherClock) {
    const otherMap = this._normalize(otherClock);
    for (const [node, time] of otherMap.entries()) {
      const current = this.clock.get(node) || 0;
      this.clock.set(node, Math.max(current, time));
    }
    this.tick();
    return this;
  }

  merge(otherClock) {
    const otherMap = this._normalize(otherClock);
    for (const [node, time] of otherMap.entries()) {
      const current = this.clock.get(node) || 0;
      this.clock.set(node, Math.max(current, time));
    }
    return this;
  }

  clone() {
    const cloned = new VectorClock(this.nodeId);
    for (const [k, v] of this.clock.entries()) {
      cloned.set(k, v);
    }
    return cloned;
  }

  _normalize(input) {
    if (input instanceof VectorClock) {
      return input.clock;
    }
    if (input instanceof Map) {
      return input;
    }
    const map = new Map();
    if (typeof input === 'object' && input !== null) {
      for (const [k, v] of Object.entries(input)) {
        map.set(k, Number(v) || 0);
      }
    }
    return map;
  }

  /**
   * Compares this vector clock with another.
   * Returns:
   *  -1 if this happens-before other (this < other)
   *   1 if other happens-before this (this > other)
   *   0 if identical (this == other)
   *  null if concurrent (this || other)
   */
  compare(otherClock) {
    const other = this._normalize(otherClock);
    const allKeys = new Set([...this.clock.keys(), ...other.keys()]);

    let thisGreater = false;
    let otherGreater = false;

    for (const key of allKeys) {
      const v1 = this.clock.get(key) || 0;
      const v2 = other.get(key) || 0;

      if (v1 > v2) {
        thisGreater = true;
      } else if (v1 < v2) {
        otherGreater = true;
      }
    }

    if (!thisGreater && !otherGreater) return 0;
    if (thisGreater && !otherGreater) return 1;
    if (!thisGreater && otherGreater) return -1;
    return null; // Concurrent / Conflict
  }

  happensBefore(otherClock) {
    return this.compare(otherClock) === -1;
  }

  isConcurrentWith(otherClock) {
    return this.compare(otherClock) === null;
  }

  isEqual(otherClock) {
    return this.compare(otherClock) === 0;
  }

  toJSON() {
    const obj = {};
    for (const [k, v] of this.clock.entries()) {
      obj[k] = v;
    }
    return obj;
  }

  toString() {
    return JSON.stringify(this.toJSON());
  }

  static fromJSON(nodeId, json) {
    return new VectorClock(nodeId, json);
  }
}

class VersionVector {
  constructor(nodeId) {
    this.nodeId = nodeId;
    this.versions = new Map();
    this.versions.set(nodeId, 0);
  }

  increment() {
    const curr = this.versions.get(this.nodeId) || 0;
    this.versions.set(this.nodeId, curr + 1);
    return this;
  }

  merge(otherVector) {
    const other = otherVector instanceof VersionVector ? otherVector.versions : new Map(Object.entries(otherVector || {}));
    for (const [node, ver] of other.entries()) {
      const current = this.versions.get(node) || 0;
      this.versions.set(node, Math.max(current, Number(ver) || 0));
    }
    return this;
  }

  isDescendantOf(ancestor) {
    const anc = ancestor instanceof VersionVector ? ancestor.versions : new Map(Object.entries(ancestor || {}));
    for (const [node, ver] of anc.entries()) {
      const myVer = this.versions.get(node) || 0;
      if (myVer < ver) {
        return false;
      }
    }
    return true;
  }

  toJSON() {
    const obj = {};
    for (const [k, v] of this.versions.entries()) {
      obj[k] = v;
    }
    return obj;
  }
}

class CausalityManager {
  constructor(localNodeId) {
    this.localNodeId = localNodeId;
    this.clock = new VectorClock(localNodeId);
    this.history = [];
    this.maxHistory = 1000;
  }

  recordEvent(eventName, payload = {}) {
    this.clock.tick();
    const event = {
      id: `evt-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name: eventName,
      nodeId: this.localNodeId,
      timestamp: Date.now(),
      vectorClock: this.clock.toJSON(),
      payload
    };

    this.history.push(event);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    return event;
  }

  processIncomingEvent(event) {
    if (!event || !event.vectorClock) {
      throw new Error('Event must contain a valid vectorClock');
    }

    const causality = this.clock.compare(event.vectorClock);
    this.clock.merge(event.vectorClock);
    this.clock.tick();

    const result = {
      event,
      causalityStatus: causality === -1 ? 'CAUSAL_DEPENDENCY' : (causality === null ? 'CONCURRENT_CONFLICT' : 'SUPERSEDED'),
      currentClock: this.clock.toJSON()
    };

    return result;
  }

  getClock() {
    return this.clock.toJSON();
  }

  getHistory() {
    return [...this.history];
  }
}

module.exports = {
  LamportClock,
  VectorClock,
  VersionVector,
  CausalityManager
};
