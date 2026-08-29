/**
 * NEXUSDIST - Dynamic Range Shard Router & Split Coordinator
 * Partitions key-value and relational data by contiguous key ranges ($[K_{start}, K_{end})$),
 * automatically splitting shards when data exceeds partition capacity thresholds.
 */

'use strict';

const { getLogger } = require('../../shared/utils/logger');
const logger = getLogger('db:range-sharding');

class ShardRange {
  constructor(shardId, startKey, endKey, primaryNode) {
    this.shardId = shardId;
    this.startKey = startKey; // Inclusive (null means -Infinity)
    this.endKey = endKey;     // Exclusive (null means +Infinity)
    this.primaryNode = primaryNode;
    this.data = new Map();    // key -> value
    this.sizeBytes = 0;
    this.maxSizeBytes = 1048576; // 1 MB split threshold for simulation
  }

  contains(key) {
    if (this.startKey !== null && key < this.startKey) return false;
    if (this.endKey !== null && key >= this.endKey) return false;
    return true;
  }

  put(key, value) {
    const valBytes = Buffer.byteLength(JSON.stringify(value));
    this.data.set(key, value);
    this.sizeBytes += valBytes;
    return this.sizeBytes >= this.maxSizeBytes;
  }

  get(key) {
    return this.data.get(key) || null;
  }
}

class RangeShardRouter {
  constructor(defaultNode = 'node-1') {
    this.shards = [
      new ShardRange('shard-0', null, null, defaultNode) // Initial unpartitioned shard (-inf, +inf)
    ];
    this.shardCounter = 1;
  }

  getShardForKey(key) {
    for (const shard of this.shards) {
      if (shard.contains(key)) return shard;
    }
    return this.shards[0];
  }

  put(key, value) {
    const shard = this.getShardForKey(key);
    const shouldSplit = shard.put(key, value);

    if (shouldSplit && shard.data.size >= 4) {
      this._splitShard(shard);
    }

    return { shardId: shard.shardId, primaryNode: shard.primaryNode };
  }

  get(key) {
    const shard = this.getShardForKey(key);
    return shard.get(key);
  }

  _splitShard(oldShard) {
    const keys = Array.from(oldShard.data.keys()).sort();
    const midIdx = Math.floor(keys.length / 2);
    const splitKey = keys[midIdx];

    logger.info(`AUTO-SPLITTING Shard ${oldShard.shardId} at key '${splitKey}'`);

    const newShardId = `shard-${this.shardCounter++}`;
    const newShard = new ShardRange(newShardId, splitKey, oldShard.endKey, `node-${(this.shardCounter % 3) + 1}`);

    // Update old shard boundary
    oldShard.endKey = splitKey;

    // Migrate upper half of data to new shard
    for (const k of keys.slice(midIdx)) {
      newShard.data.set(k, oldShard.data.get(k));
      oldShard.data.delete(k);
    }

    // Insert new shard into routing table
    const oldIdx = this.shards.indexOf(oldShard);
    this.shards.splice(oldIdx + 1, 0, newShard);

    logger.info(`Split complete. Shards count: ${this.shards.length}`);
  }

  getSnapshot() {
    return {
      totalShards: this.shards.length,
      shards: this.shards.map(s => ({
        shardId: s.shardId,
        range: `[${s.startKey || '-∞'}, ${s.endKey || '+∞'})`,
        node: s.primaryNode,
        keysCount: s.data.size,
        sizeBytes: s.sizeBytes
      }))
    };
  }
}

module.exports = {
  ShardRange,
  RangeShardRouter
};
