/**
 * NEXUSDIST - Multi-Node Distributed Cache Cluster
 * Shards cached keys across cluster nodes using Consistent Hashing (Virtual Nodes),
 * provides Singleflight cache stampede protection, and manages TTL lease expirations.
 */

'use strict';

const ARCCache = require('./arc-cache');
const crypto = require('crypto');
const { getLogger } = require('../utils/logger');
const logger = getLogger('cache:cluster');

class CacheNode {
  constructor(nodeId, capacity = 10000) {
    this.nodeId = nodeId;
    this.cache = new ARCCache(capacity);
    this.inFlightFetches = new Map(); // key -> Promise
  }
}

class DistributedCacheCluster {
  constructor(options = {}) {
    this.virtualNodesPerPhysical = options.vnodes || 64;
    this.nodes = new Map(); // nodeId -> CacheNode
    this.ring = [];         // Array of { hash: number, nodeId: string }
  }

  _hash(str) {
    const md5 = crypto.createHash('md5').update(String(str)).digest();
    return md5.readUInt32BE(0);
  }

  addNode(nodeId, capacity = 10000) {
    const node = new CacheNode(nodeId, capacity);
    this.nodes.set(nodeId, node);

    for (let i = 0; i < this.virtualNodesPerPhysical; i++) {
      const vnodeKey = `${nodeId}#vnode_${i}`;
      const hash = this._hash(vnodeKey);
      this.ring.push({ hash, nodeId });
    }

    this.ring.sort((a, b) => a.hash - b.hash);
    logger.info(`Added physical cache node ${nodeId} (${this.virtualNodesPerPhysical} vnodes)`);
    return node;
  }

  _getNodeForKey(key) {
    if (this.ring.length === 0) return null;
    const h = this._hash(key);

    let low = 0;
    let high = this.ring.length - 1;
    let targetIdx = 0;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (this.ring[mid].hash >= h) {
        targetIdx = mid;
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }

    const winningNodeId = this.ring[targetIdx].nodeId;
    return this.nodes.get(winningNodeId);
  }

  get(key) {
    const node = this._getNodeForKey(key);
    if (!node) return null;
    return node.cache.get(key);
  }

  set(key, value) {
    const node = this._getNodeForKey(key);
    if (!node) return false;
    node.cache.set(key, value);
    return true;
  }

  /**
   * Singleflight pattern: Coalesce concurrent cache misses to DB into a single compute call
   */
  async fetchOrCompute(key, computeFn) {
    const cached = this.get(key);
    if (cached !== null) return cached;

    const node = this._getNodeForKey(key);
    if (!node) return await computeFn();

    if (node.inFlightFetches.has(key)) {
      return await node.inFlightFetches.get(key);
    }

    const promise = (async () => {
      try {
        const val = await computeFn();
        this.set(key, val);
        return val;
      } finally {
        node.inFlightFetches.delete(key);
      }
    })();

    node.inFlightFetches.set(key, promise);
    return await promise;
  }

  getSnapshot() {
    const nodesSummary = {};
    for (const [id, node] of this.nodes.entries()) {
      nodesSummary[id] = node.cache.getSnapshot();
    }

    return {
      clusterNodeCount: this.nodes.size,
      totalVNodesOnRing: this.ring.length,
      nodes: nodesSummary
    };
  }
}

module.exports = {
  CacheNode,
  DistributedCacheCluster
};
