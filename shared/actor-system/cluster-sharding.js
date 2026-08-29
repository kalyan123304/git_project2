/**
 * NEXUSDIST - Akka Cluster Sharding Simulator
 * Automatically distributes stateful actor entities across cluster nodes (ShardRegions),
 * routes entity messages by Shard ID, and handles node rebalances.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('actor:cluster-sharding');

class ShardCoordinator {
  constructor(numberOfShards = 30) {
    this.numberOfShards = numberOfShards;
    this.shardAllocations = new Map(); // shardId -> nodeId
    this.nodes = new Set();
  }

  registerNode(nodeId) {
    this.nodes.add(nodeId);
    this._rebalance();
  }

  deregisterNode(nodeId) {
    this.nodes.delete(nodeId);
    for (const [shardId, hostNode] of this.shardAllocations.entries()) {
      if (hostNode === nodeId) {
        this.shardAllocations.delete(shardId);
      }
    }
    this._rebalance();
  }

  _rebalance() {
    if (this.nodes.size === 0) return;
    const nodeList = Array.from(this.nodes);

    for (let shardId = 0; shardId < this.numberOfShards; shardId++) {
      if (!this.shardAllocations.has(shardId)) {
        const assignedNode = nodeList[shardId % nodeList.length];
        this.shardAllocations.set(shardId, assignedNode);
      }
    }
  }

  getNodeForShard(shardId) {
    return this.shardAllocations.get(shardId) || null;
  }
}

class ShardRegion {
  constructor(typeName, coordinator, options = {}) {
    this.typeName = typeName;
    this.coordinator = coordinator;
    this.numberOfShards = coordinator.numberOfShards;
    this.entities = new Map(); // entityId -> ActorInstance
    this.extractEntityId = options.extractEntityId || ((msg) => msg.entityId);
    this.extractShardId = options.extractShardId || ((msg) => {
      const id = this.extractEntityId(msg);
      let hash = 0;
      for (let i = 0; i < String(id).length; i++) {
        hash = (hash * 31 + String(id).charCodeAt(i)) >>> 0;
      }
      return hash % this.numberOfShards;
    });
  }

  async deliverMessage(message) {
    const entityId = this.extractEntityId(message);
    const shardId = this.extractShardId(message);
    const targetNode = this.coordinator.getNodeForShard(shardId);

    logger.debug(`Routed entity message '${entityId}' to Shard #${shardId} on node '${targetNode}'`);
    return {
      entityId,
      shardId,
      targetNode,
      delivered: true,
      timestamp: Date.now()
    };
  }
}

module.exports = {
  ShardCoordinator,
  ShardRegion
};
