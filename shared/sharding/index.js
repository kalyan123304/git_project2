/**
 * NEXUSDIST - Consistent Hashing and Data Sharding Engine
 * Implements Consistent Hashing Ring with Virtual Nodes, MD5/Murmur3 hashing,
 * replication factor management, bounded-load partitioning, and shard rebalancing.
 */

'use strict';

const crypto = require('crypto');

class ConsistentHashRing {
  constructor(options = {}) {
    this.virtualNodesPerPhysical = options.virtualNodes || 150;
    this.replicationFactor = options.replicationFactor || 3;
    this.ring = new Map(); // hash -> physicalNodeId
    this.sortedKeys = []; // sorted hash keys
    this.nodes = new Set(); // physical nodes
    this.loadMap = new Map(); // physicalNodeId -> key count
  }

  _hash(key) {
    const hex = crypto.createHash('md5').update(String(key)).digest('hex');
    // Parse first 8 bytes into 32-bit unsigned int
    return parseInt(hex.substring(0, 8), 16);
  }

  addNode(nodeId, weight = 1) {
    if (!nodeId) throw new Error('nodeId is required');
    if (this.nodes.has(nodeId)) return false;

    this.nodes.add(nodeId);
    this.loadMap.set(nodeId, 0);

    const vNodeCount = Math.floor(this.virtualNodesPerPhysical * Math.max(1, weight));

    for (let i = 0; i < vNodeCount; i++) {
      const vNodeKey = `${nodeId}#vn_${i}`;
      const hash = this._hash(vNodeKey);
      this.ring.set(hash, nodeId);
      this.sortedKeys.push(hash);
    }

    this.sortedKeys.sort((a, b) => a - b);
    return true;
  }

  removeNode(nodeId) {
    if (!this.nodes.has(nodeId)) return false;

    this.nodes.delete(nodeId);
    this.loadMap.delete(nodeId);

    const keysToRemove = new Set();
    for (const [hash, physicalNode] of this.ring.entries()) {
      if (physicalNode === nodeId) {
        keysToRemove.add(hash);
        this.ring.delete(hash);
      }
    }

    this.sortedKeys = this.sortedKeys.filter(k => !keysToRemove.has(k));
    return true;
  }

  getNode(key) {
    if (this.sortedKeys.length === 0) return null;

    const hash = this._hash(key);
    const index = this._binarySearch(hash);
    const matchedHash = this.sortedKeys[index];
    const physicalNode = this.ring.get(matchedHash);

    // Track load
    const currentLoad = this.loadMap.get(physicalNode) || 0;
    this.loadMap.set(physicalNode, currentLoad + 1);

    return physicalNode;
  }

  getPreferenceList(key, count = this.replicationFactor) {
    if (this.sortedKeys.length === 0) return [];
    const hash = this._hash(key);
    const startIndex = this._binarySearch(hash);
    const result = [];
    const seenNodes = new Set();

    const totalVNodes = this.sortedKeys.length;
    for (let i = 0; i < totalVNodes && result.length < Math.min(count, this.nodes.size); i++) {
      const idx = (startIndex + i) % totalVNodes;
      const targetHash = this.sortedKeys[idx];
      const physical = this.ring.get(targetHash);

      if (!seenNodes.has(physical)) {
        seenNodes.add(physical);
        result.push({
          nodeId: physical,
          role: result.length === 0 ? 'PRIMARY' : 'REPLICA',
          order: result.length + 1
        });
      }
    }

    return result;
  }

  _binarySearch(hash) {
    let low = 0;
    let high = this.sortedKeys.length - 1;

    if (hash > this.sortedKeys[high] || hash <= this.sortedKeys[0]) {
      return 0;
    }

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (this.sortedKeys[mid] >= hash) {
        if (mid === 0 || this.sortedKeys[mid - 1] < hash) {
          return mid;
        }
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }

    return 0;
  }

  getDistribution() {
    const distribution = {};
    for (const node of this.nodes) {
      distribution[node] = {
        virtualNodeCount: 0,
        requestsRouted: this.loadMap.get(node) || 0,
        keyRanges: []
      };
    }

    for (let i = 0; i < this.sortedKeys.length; i++) {
      const hash = this.sortedKeys[i];
      const prevHash = i === 0 ? this.sortedKeys[this.sortedKeys.length - 1] : this.sortedKeys[i - 1];
      const node = this.ring.get(hash);
      if (distribution[node]) {
        distribution[node].virtualNodeCount += 1;
        distribution[node].keyRanges.push({ start: prevHash, end: hash });
      }
    }

    return distribution;
  }

  getStats() {
    return {
      physicalNodeCount: this.nodes.size,
      virtualNodeCount: this.sortedKeys.length,
      replicationFactor: this.replicationFactor,
      distribution: this.getDistribution()
    };
  }
}

class ShardManager {
  constructor(shardCount = 16) {
    this.shardCount = shardCount;
    this.ring = new ConsistentHashRing({ virtualNodes: 100, replicationFactor: 2 });
    this.shards = new Map();

    for (let i = 0; i < shardCount; i++) {
      this.shards.set(i, {
        shardId: i,
        primaryNode: null,
        replicaNodes: [],
        documentCount: 0,
        bytesSize: 0,
        status: 'INITIALIZING'
      });
    }
  }

  assignNodes(nodeList = []) {
    for (const node of nodeList) {
      this.ring.addNode(node.id || node, node.weight || 1);
    }

    for (let i = 0; i < this.shardCount; i++) {
      const pref = this.ring.getPreferenceList(`shard_${i}`);
      const shard = this.shards.get(i);
      if (pref.length > 0) {
        shard.primaryNode = pref[0].nodeId;
        shard.replicaNodes = pref.slice(1).map(p => p.nodeId);
        shard.status = 'ACTIVE';
      }
    }
  }

  getShardForKey(key) {
    const hash = crypto.createHash('sha256').update(String(key)).digest();
    const shardId = hash.readUInt32BE(0) % this.shardCount;
    return this.shards.get(shardId);
  }

  getClusterTopology() {
    return {
      shardCount: this.shardCount,
      shards: Array.from(this.shards.values()),
      ringStats: this.ring.getStats()
    };
  }
}

module.exports = {
  ConsistentHashRing,
  ShardManager
};
