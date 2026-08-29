/**
 * NEXUSDIST - Comprehensive CRDT (Conflict-Free Replicated Data Types) Suite
 * Implements state-based (CvRDT) and operation-based (CmRDT) convergence data structures:
 * - G-Counter (Grow-only Counter)
 * - PN-Counter (Positive-Negative Counter)
 * - G-Set (Grow-only Set)
 * - TwoPhaseSet (2P-Set)
 * - LWWElementSet (Last-Write-Wins Element Set)
 * - ORSet (Observed-Remove Set with unique UUID tags)
 * - RGASequence (Replicated Growable Array for distributed text/sequences)
 * - MVRegister (Multi-Value Register with Dotted Version Vectors)
 */

'use strict';

const crypto = require('crypto');

function generateUUID() {
  return crypto.randomBytes(8).toString('hex');
}

/**
 * Grow-Only Counter (G-Counter)
 * Monotonically increasing counter distributed across N nodes.
 */
class GCounter {
  constructor(nodeId, state = {}) {
    if (!nodeId) throw new Error('GCounter requires a unique nodeId');
    this.nodeId = nodeId;
    this.state = Object.assign({}, state);
    if (this.state[this.nodeId] === undefined) {
      this.state[this.nodeId] = 0;
    }
  }

  increment(amount = 1) {
    if (typeof amount !== 'number' || amount < 0) {
      throw new Error('Increment amount must be a non-negative number');
    }
    this.state[this.nodeId] = (this.state[this.nodeId] || 0) + amount;
    return this.value;
  }

  get value() {
    let sum = 0;
    for (const key of Object.keys(this.state)) {
      sum += this.state[key];
    }
    return sum;
  }

  merge(otherCounter) {
    if (!otherCounter || typeof otherCounter.state !== 'object') {
      throw new Error('Invalid counter passed to merge');
    }
    const mergedState = Object.assign({}, this.state);
    for (const [node, count] of Object.entries(otherCounter.state)) {
      mergedState[node] = Math.max(mergedState[node] || 0, count);
    }
    this.state = mergedState;
    return this;
  }

  clone() {
    return new GCounter(this.nodeId, Object.assign({}, this.state));
  }

  toJSON() {
    return {
      type: 'GCounter',
      nodeId: this.nodeId,
      value: this.value,
      state: Object.assign({}, this.state)
    };
  }
}

/**
 * Positive-Negative Counter (PN-Counter)
 * Supports both increments and decrements using two internal G-Counters.
 */
class PNCounter {
  constructor(nodeId, state = null) {
    if (!nodeId) throw new Error('PNCounter requires a unique nodeId');
    this.nodeId = nodeId;
    if (state && state.P && state.N) {
      this.P = new GCounter(nodeId, state.P);
      this.N = new GCounter(nodeId, state.N);
    } else {
      this.P = new GCounter(nodeId);
      this.N = new GCounter(nodeId);
    }
  }

  increment(amount = 1) {
    if (typeof amount !== 'number' || amount < 0) {
      throw new Error('Increment amount must be a non-negative number');
    }
    this.P.increment(amount);
    return this.value;
  }

  decrement(amount = 1) {
    if (typeof amount !== 'number' || amount < 0) {
      throw new Error('Decrement amount must be a non-negative number');
    }
    this.N.increment(amount);
    return this.value;
  }

  get value() {
    return this.P.value - this.N.value;
  }

  merge(otherPNCounter) {
    if (!otherPNCounter || !otherPNCounter.P || !otherPNCounter.N) {
      throw new Error('Invalid PNCounter passed to merge');
    }
    this.P.merge(otherPNCounter.P);
    this.N.merge(otherPNCounter.N);
    return this;
  }

  clone() {
    return new PNCounter(this.nodeId, {
      P: Object.assign({}, this.P.state),
      N: Object.assign({}, this.N.state)
    });
  }

  toJSON() {
    return {
      type: 'PNCounter',
      nodeId: this.nodeId,
      value: this.value,
      state: {
        P: Object.assign({}, this.P.state),
        N: Object.assign({}, this.N.state)
      }
    };
  }
}

/**
 * Grow-Only Set (G-Set)
 * Monotonically expanding set with idempotence and commutative union merge.
 */
class GSet {
  constructor(items = []) {
    this.elements = new Set(items);
  }

  add(element) {
    this.elements.add(element);
    return this;
  }

  has(element) {
    return this.elements.has(element);
  }

  get size() {
    return this.elements.size;
  }

  values() {
    return Array.from(this.elements);
  }

  merge(otherSet) {
    if (!otherSet || !(otherSet instanceof GSet)) {
      throw new Error('Invalid GSet passed to merge');
    }
    for (const val of otherSet.elements) {
      this.elements.add(val);
    }
    return this;
  }

  clone() {
    return new GSet(Array.from(this.elements));
  }

  toJSON() {
    return {
      type: 'GSet',
      elements: Array.from(this.elements),
      size: this.elements.size
    };
  }
}

/**
 * Two-Phase Set (2P-Set)
 * Supports element addition and deletion using an Add Set (A) and Remove Set (R).
 * Once removed, an element cannot be re-added.
 */
class TwoPhaseSet {
  constructor(addItems = [], removeItems = []) {
    this.addSet = new GSet(addItems);
    this.removeSet = new GSet(removeItems);
  }

  add(element) {
    this.addSet.add(element);
    return this;
  }

  remove(element) {
    if (this.addSet.has(element)) {
      this.removeSet.add(element);
    }
    return this;
  }

  has(element) {
    return this.addSet.has(element) && !this.removeSet.has(element);
  }

  values() {
    const result = [];
    for (const el of this.addSet.values()) {
      if (!this.removeSet.has(el)) {
        result.push(el);
      }
    }
    return result;
  }

  get size() {
    return this.values().length;
  }

  merge(other2PSet) {
    if (!other2PSet || !(other2PSet instanceof TwoPhaseSet)) {
      throw new Error('Invalid TwoPhaseSet passed to merge');
    }
    this.addSet.merge(other2PSet.addSet);
    this.removeSet.merge(other2PSet.removeSet);
    return this;
  }

  clone() {
    return new TwoPhaseSet(this.addSet.values(), this.removeSet.values());
  }

  toJSON() {
    return {
      type: 'TwoPhaseSet',
      elements: this.values(),
      addSet: this.addSet.values(),
      removeSet: this.removeSet.values()
    };
  }
}

/**
 * Last-Write-Wins Element Set (LWW-Element-Set)
 * Uses high-resolution timestamps with bias resolution (add bias or remove bias).
 */
class LWWElementSet {
  constructor(options = {}) {
    this.bias = options.bias || 'add'; // 'add' or 'remove'
    this.addMap = new Map();    // element -> timestamp
    this.removeMap = new Map(); // element -> timestamp
  }

  add(element, timestamp = Date.now()) {
    const existing = this.addMap.get(element) || 0;
    if (timestamp >= existing) {
      this.addMap.set(element, timestamp);
    }
    return this;
  }

  remove(element, timestamp = Date.now()) {
    const existing = this.removeMap.get(element) || 0;
    if (timestamp >= existing) {
      this.removeMap.set(element, timestamp);
    }
    return this;
  }

  has(element) {
    const addTime = this.addMap.get(element);
    if (addTime === undefined) return false;
    const removeTime = this.removeMap.get(element);
    if (removeTime === undefined) return true;

    if (addTime > removeTime) return true;
    if (removeTime > addTime) return false;
    return this.bias === 'add';
  }

  values() {
    const result = [];
    for (const element of this.addMap.keys()) {
      if (this.has(element)) {
        result.push(element);
      }
    }
    return result;
  }

  get size() {
    return this.values().length;
  }

  merge(otherLWW) {
    if (!otherLWW || !(otherLWW instanceof LWWElementSet)) {
      throw new Error('Invalid LWWElementSet passed to merge');
    }
    for (const [el, ts] of otherLWW.addMap.entries()) {
      const cur = this.addMap.get(el) || 0;
      if (ts > cur) this.addMap.set(el, ts);
    }
    for (const [el, ts] of otherLWW.removeMap.entries()) {
      const cur = this.removeMap.get(el) || 0;
      if (ts > cur) this.removeMap.set(el, ts);
    }
    return this;
  }

  clone() {
    const copy = new LWWElementSet({ bias: this.bias });
    for (const [k, v] of this.addMap.entries()) copy.addMap.set(k, v);
    for (const [k, v] of this.removeMap.entries()) copy.removeMap.set(k, v);
    return copy;
  }

  toJSON() {
    return {
      type: 'LWWElementSet',
      bias: this.bias,
      elements: this.values(),
      addMap: Object.fromEntries(this.addMap),
      removeMap: Object.fromEntries(this.removeMap)
    };
  }
}

/**
 * Observed-Remove Set (OR-Set / 2P2-Set)
 * Elements are tagged with globally unique IDs on addition. Removal deletes observed tags.
 * Allows elements to be safely re-added without tombstone interference.
 */
class ORSet {
  constructor(nodeId) {
    this.nodeId = nodeId || generateUUID();
    this.addEntries = new Map(); // tag -> { element, timestamp, nodeId }
    this.removeTags = new Set(); // Set of observed removed tags
  }

  add(element) {
    const tag = `${this.nodeId}:${Date.now()}:${generateUUID()}`;
    this.addEntries.set(tag, {
      element,
      timestamp: Date.now(),
      nodeId: this.nodeId
    });
    return tag;
  }

  remove(element) {
    const removedTags = [];
    for (const [tag, entry] of this.addEntries.entries()) {
      if (entry.element === element) {
        this.removeTags.add(tag);
        removedTags.push(tag);
      }
    }
    return removedTags;
  }

  has(element) {
    for (const [tag, entry] of this.addEntries.entries()) {
      if (entry.element === element && !this.removeTags.has(tag)) {
        return true;
      }
    }
    return false;
  }

  values() {
    const distinct = new Set();
    for (const [tag, entry] of this.addEntries.entries()) {
      if (!this.removeTags.has(tag)) {
        distinct.add(entry.element);
      }
    }
    return Array.from(distinct);
  }

  get size() {
    return this.values().length;
  }

  merge(otherORSet) {
    if (!otherORSet || !(otherORSet instanceof ORSet)) {
      throw new Error('Invalid ORSet passed to merge');
    }
    for (const [tag, entry] of otherORSet.addEntries.entries()) {
      if (!this.addEntries.has(tag)) {
        this.addEntries.set(tag, entry);
      }
    }
    for (const tag of otherORSet.removeTags) {
      this.removeTags.add(tag);
    }
    return this;
  }

  clone() {
    const copy = new ORSet(this.nodeId);
    for (const [k, v] of this.addEntries.entries()) {
      copy.addEntries.set(k, Object.assign({}, v));
    }
    for (const tag of this.removeTags) {
      copy.removeTags.add(tag);
    }
    return copy;
  }

  toJSON() {
    return {
      type: 'ORSet',
      nodeId: this.nodeId,
      elements: this.values(),
      activeEntriesCount: this.addEntries.size - this.removeTags.size,
      totalTagsCount: this.addEntries.size,
      removedTagsCount: this.removeTags.size
    };
  }
}

/**
 * Replicated Growable Array (RGA) Sequence
 * Tree/List CRDT for collaborative real-time text and structured sequence editing.
 */
class RGANode {
  constructor(id, value, parentId = null) {
    this.id = id;               // 'nodeId:timestamp:seq'
    this.value = value;
    this.parentId = parentId;   // id of preceding element
    this.deleted = false;
    this.timestamp = Date.now();
  }
}

class RGASequence {
  constructor(nodeId) {
    this.nodeId = nodeId || generateUUID();
    this.seqCounter = 0;
    this.nodes = []; // Array of RGANodes in total order
    this.nodeMap = new Map(); // id -> RGANode
  }

  _generateId() {
    this.seqCounter++;
    return `${this.nodeId}:${Date.now()}:${this.seqCounter}`;
  }

  insert(index, value) {
    const id = this._generateId();
    let parentId = null;

    if (index > 0) {
      // Find the visible item before this index
      let visibleCount = 0;
      for (const node of this.nodes) {
        if (!node.deleted) {
          visibleCount++;
          if (visibleCount === index) {
            parentId = node.id;
            break;
          }
        }
      }
    }

    const newNode = new RGANode(id, value, parentId);
    this._integrate(newNode);
    return id;
  }

  _integrate(newNode) {
    if (this.nodeMap.has(newNode.id)) return; // Idempotent

    this.nodeMap.set(newNode.id, newNode);

    if (this.nodes.length === 0) {
      this.nodes.push(newNode);
      return;
    }

    if (!newNode.parentId) {
      // Insert at head or before first node based on ID ordering
      let insertIndex = 0;
      while (insertIndex < this.nodes.length && this.nodes[insertIndex].parentId === null) {
        if (newNode.id > this.nodes[insertIndex].id) break;
        insertIndex++;
      }
      this.nodes.splice(insertIndex, 0, newNode);
      return;
    }

    const parentIdx = this.nodes.findIndex(n => n.id === newNode.parentId);
    if (parentIdx === -1) {
      // Parent not found yet; append to end
      this.nodes.push(newNode);
      return;
    }

    let insertIndex = parentIdx + 1;
    while (insertIndex < this.nodes.length) {
      const current = this.nodes[insertIndex];
      if (current.parentId !== newNode.parentId) {
        break;
      }
      if (newNode.id > current.id) {
        break;
      }
      insertIndex++;
    }

    this.nodes.splice(insertIndex, 0, newNode);
  }

  delete(index) {
    let visibleCount = 0;
    for (const node of this.nodes) {
      if (!node.deleted) {
        if (visibleCount === index) {
          node.deleted = true;
          return node.id;
        }
        visibleCount++;
      }
    }
    return null;
  }

  getText() {
    return this.nodes
      .filter(n => !n.deleted)
      .map(n => n.value)
      .join('');
  }

  getValues() {
    return this.nodes
      .filter(n => !n.deleted)
      .map(n => n.value);
  }

  get length() {
    return this.nodes.filter(n => !n.deleted).length;
  }

  merge(otherRGA) {
    if (!otherRGA || !(otherRGA instanceof RGASequence)) {
      throw new Error('Invalid RGASequence passed to merge');
    }
    for (const node of otherRGA.nodes) {
      if (!this.nodeMap.has(node.id)) {
        const copy = new RGANode(node.id, node.value, node.parentId);
        copy.deleted = node.deleted;
        copy.timestamp = node.timestamp;
        this._integrate(copy);
      } else {
        const existing = this.nodeMap.get(node.id);
        if (node.deleted) existing.deleted = true;
      }
    }
    return this;
  }

  toJSON() {
    return {
      type: 'RGASequence',
      nodeId: this.nodeId,
      text: this.getText(),
      length: this.length,
      totalNodes: this.nodes.length
    };
  }
}

/**
 * Multi-Value Register (MV-Register)
 * Encapsulates version-vector tracked concurrent values. Returns all conflicting
 * concurrent writes (siblings) until resolved by application logic.
 */
class MVRegister {
  constructor(nodeId) {
    this.nodeId = nodeId || generateUUID();
    this.versionVector = {}; // nodeId -> counter
    this.entries = [];       // Array of { value, versionVector, timestamp }
  }

  set(value) {
    this.versionVector[this.nodeId] = (this.versionVector[this.nodeId] || 0) + 1;
    const currentVV = Object.assign({}, this.versionVector);
    this.entries = [{
      value,
      versionVector: currentVV,
      timestamp: Date.now()
    }];
    return this;
  }

  getValues() {
    return this.entries.map(e => e.value);
  }

  get value() {
    if (this.entries.length === 0) return null;
    if (this.entries.length === 1) return this.entries[0].value;
    // Conflict: return array of sibling values
    return this.entries.map(e => e.value);
  }

  hasConflict() {
    return this.entries.length > 1;
  }

  _isDominating(vv1, vv2) {
    let strictlyGreater = false;
    const allKeys = new Set([...Object.keys(vv1), ...Object.keys(vv2)]);
    for (const k of allKeys) {
      const v1 = vv1[k] || 0;
      const v2 = vv2[k] || 0;
      if (v1 < v2) return false;
      if (v1 > v2) strictlyGreater = true;
    }
    return strictlyGreater;
  }

  merge(otherRegister) {
    if (!otherRegister || !(otherRegister instanceof MVRegister)) {
      throw new Error('Invalid MVRegister passed to merge');
    }

    const allEntries = [...this.entries, ...otherRegister.entries];
    const surviving = [];

    for (let i = 0; i < allEntries.length; i++) {
      let superseded = false;
      for (let j = 0; j < allEntries.length; j++) {
        if (i !== j && this._isDominating(allEntries[j].versionVector, allEntries[i].versionVector)) {
          superseded = true;
          break;
        }
      }
      if (!superseded) {
        const isDuplicate = surviving.some(s =>
          JSON.stringify(s.versionVector) === JSON.stringify(allEntries[i].versionVector) &&
          JSON.stringify(s.value) === JSON.stringify(allEntries[i].value)
        );
        if (!isDuplicate) {
          surviving.push(allEntries[i]);
        }
      }
    }

    this.entries = surviving;

    // Merge version vectors
    const mergedVV = Object.assign({}, this.versionVector);
    for (const [n, c] of Object.entries(otherRegister.versionVector)) {
      mergedVV[n] = Math.max(mergedVV[n] || 0, c);
    }
    this.versionVector = mergedVV;

    return this;
  }

  toJSON() {
    return {
      type: 'MVRegister',
      nodeId: this.nodeId,
      values: this.getValues(),
      hasConflict: this.hasConflict(),
      versionVector: Object.assign({}, this.versionVector)
    };
  }
}

/**
 * CRDT Manager / Studio Hub
 * Coordinates named CRDT instances for distributed state synchronization.
 */
class CRDTManager {
  constructor(nodeId) {
    this.nodeId = nodeId || generateUUID();
    this.counters = new Map();
    this.sets = new Map();
    this.registers = new Map();
    this.sequences = new Map();
  }

  getCounter(name, type = 'PN') {
    const key = `counter:${name}`;
    if (!this.counters.has(key)) {
      const counter = type === 'G' ? new GCounter(this.nodeId) : new PNCounter(this.nodeId);
      this.counters.set(key, counter);
    }
    return this.counters.get(key);
  }

  getSet(name, type = 'OR') {
    const key = `set:${name}`;
    if (!this.sets.has(key)) {
      let setInstance;
      if (type === 'G') setInstance = new GSet();
      else if (type === '2P') setInstance = new TwoPhaseSet();
      else if (type === 'LWW') setInstance = new LWWElementSet();
      else setInstance = new ORSet(this.nodeId);

      this.sets.set(key, setInstance);
    }
    return this.sets.get(key);
  }

  getRegister(name) {
    const key = `reg:${name}`;
    if (!this.registers.has(key)) {
      this.registers.set(key, new MVRegister(this.nodeId));
    }
    return this.registers.get(key);
  }

  getSequence(name) {
    const key = `seq:${name}`;
    if (!this.sequences.has(key)) {
      this.sequences.set(key, new RGASequence(this.nodeId));
    }
    return this.sequences.get(key);
  }

  getAllSnapshots() {
    const result = {
      nodeId: this.nodeId,
      counters: {},
      sets: {},
      registers: {},
      sequences: {}
    };

    for (const [k, v] of this.counters.entries()) result.counters[k] = v.toJSON();
    for (const [k, v] of this.sets.entries()) result.sets[k] = v.toJSON();
    for (const [k, v] of this.registers.entries()) result.registers[k] = v.toJSON();
    for (const [k, v] of this.sequences.entries()) result.sequences[k] = v.toJSON();

    return result;
  }
}

module.exports = {
  GCounter,
  PNCounter,
  GSet,
  TwoPhaseSet,
  LWWElementSet,
  ORSet,
  RGASequence,
  MVRegister,
  CRDTManager
};
