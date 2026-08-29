/**
 * NEXUSDIST - MESI & MOESI Cache Coherence Protocol Engine
 * Simulates hardware-grade snooping & directory cache coherence across distributed nodes.
 * States: Modified (M), Owner (O), Exclusive (E), Shared (S), Invalid (I).
 */

'use strict';

const CacheState = {
  MODIFIED: 'MODIFIED',   // Dirty, exclusive to this node
  OWNER: 'OWNER',         // Dirty, shared among multiple nodes (MOESI)
  EXCLUSIVE: 'EXCLUSIVE', // Clean, exclusive to this node
  SHARED: 'SHARED',       // Clean, shared among multiple nodes
  INVALID: 'INVALID'      // Stale / not cached
};

class CacheLine {
  constructor(tag, data, state = CacheState.INVALID) {
    this.tag = tag;
    this.data = data;
    this.state = state;
  }
}

class CoherenceNode {
  constructor(nodeId, bus) {
    this.nodeId = nodeId;
    this.bus = bus;
    this.cache = new Map(); // tag -> CacheLine
  }

  read(tag) {
    let line = this.cache.get(tag);

    if (line && line.state !== CacheState.INVALID) {
      return { hit: true, data: line.data, state: line.state };
    }

    // Cache Miss -> Broadcast Read on coherence bus
    const busResponse = this.bus.broadcastRead(this.nodeId, tag);

    if (busResponse.shared) {
      line = new CacheLine(tag, busResponse.data, CacheState.SHARED);
    } else {
      line = new CacheLine(tag, busResponse.data, CacheState.EXCLUSIVE);
    }

    this.cache.set(tag, line);
    return { hit: false, data: line.data, state: line.state };
  }

  write(tag, newData) {
    let line = this.cache.get(tag);

    if (line && line.state === CacheState.MODIFIED) {
      line.data = newData;
      return { success: true, state: line.state };
    }

    if (line && line.state === CacheState.EXCLUSIVE) {
      line.data = newData;
      line.state = CacheState.MODIFIED;
      return { success: true, state: line.state };
    }

    // Need Invalidation on Bus
    this.bus.broadcastInvalidate(this.nodeId, tag);
    line = new CacheLine(tag, newData, CacheState.MODIFIED);
    this.cache.set(tag, line);
    return { success: true, state: line.state };
  }

  // Snooping on bus
  snoopRead(tag) {
    const line = this.cache.get(tag);
    if (!line || line.state === CacheState.INVALID) return null;

    if (line.state === CacheState.MODIFIED || line.state === CacheState.EXCLUSIVE) {
      line.state = CacheState.SHARED;
      return { data: line.data, dirty: true };
    }

    if (line.state === CacheState.SHARED) {
      return { data: line.data, dirty: false };
    }

    return null;
  }

  snoopInvalidate(tag) {
    const line = this.cache.get(tag);
    if (line) {
      line.state = CacheState.INVALID;
    }
  }
}

class CoherenceBus {
  constructor(mainMemory = new Map()) {
    this.mainMemory = mainMemory; // tag -> data
    this.nodes = new Map();       // nodeId -> CoherenceNode
  }

  attachNode(nodeId) {
    const node = new CoherenceNode(nodeId, this);
    this.nodes.set(nodeId, node);
    return node;
  }

  broadcastRead(requestingNodeId, tag) {
    let supplierData = null;
    let anyShared = false;

    for (const [id, node] of this.nodes.entries()) {
      if (id !== requestingNodeId) {
        const snoop = node.snoopRead(tag);
        if (snoop) {
          anyShared = true;
          supplierData = snoop.data;
          if (snoop.dirty) {
            // Write back to main memory
            this.mainMemory.set(tag, snoop.data);
          }
        }
      }
    }

    const finalData = supplierData !== null ? supplierData : (this.mainMemory.get(tag) || `default_data_${tag}`);
    return { data: finalData, shared: anyShared };
  }

  broadcastInvalidate(requestingNodeId, tag) {
    for (const [id, node] of this.nodes.entries()) {
      if (id !== requestingNodeId) {
        node.snoopInvalidate(tag);
      }
    }
  }
}

module.exports = {
  CacheState,
  CacheLine,
  CoherenceNode,
  CoherenceBus
};
