/**
 * Unit Tests - Consistent Hashing Ring & Shard Manager
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { ConsistentHashRing, ShardManager } = require('../../shared/sharding');

describe('Consistent Hashing & Sharding Tests', () => {
  it('should initialize empty ring', () => {
    const ring = new ConsistentHashRing();
    expect(ring.getNode('some_key')).toBe(null);
  });

  it('should add physical nodes with virtual node expansion', () => {
    const ring = new ConsistentHashRing({ virtualNodes: 50 });
    ring.addNode('node-1');
    ring.addNode('node-2');

    const stats = ring.getStats();
    expect(stats.physicalNodeCount).toBe(2);
    expect(stats.virtualNodeCount).toBe(100);
  });

  it('should deterministically route identical keys to the same node', () => {
    const ring = new ConsistentHashRing({ virtualNodes: 100 });
    ring.addNode('server-alpha');
    ring.addNode('server-beta');
    ring.addNode('server-gamma');

    const nodeA1 = ring.getNode('user:100049');
    const nodeA2 = ring.getNode('user:100049');
    const nodeB1 = ring.getNode('order:99281');
    const nodeB2 = ring.getNode('order:99281');

    expect(nodeA1).toBe(nodeA2);
    expect(nodeB1).toBe(nodeB2);
    expect(typeof nodeA1).toBe('string');
  });

  it('should return preference list with replication factor', () => {
    const ring = new ConsistentHashRing({ virtualNodes: 100, replicationFactor: 3 });
    ring.addNode('node-A');
    ring.addNode('node-B');
    ring.addNode('node-C');

    const prefList = ring.getPreferenceList('task:5512');
    expect(prefList.length).toBe(3);
    expect(prefList[0].role).toBe('PRIMARY');
    expect(prefList[1].role).toBe('REPLICA');
    expect(prefList[2].role).toBe('REPLICA');
  });

  it('should remove node and redistribute traffic', () => {
    const ring = new ConsistentHashRing({ virtualNodes: 50 });
    ring.addNode('node-1');
    ring.addNode('node-2');

    ring.removeNode('node-1');
    expect(ring.getStats().physicalNodeCount).toBe(1);
    expect(ring.getNode('any_key')).toBe('node-2');
  });

  it('ShardManager should partition keys across bounded shards', () => {
    const sm = new ShardManager(16);
    sm.assignNodes(['node-A', 'node-B', 'node-C']);

    const shard1 = sm.getShardForKey('customer_99');
    const shard2 = sm.getShardForKey('customer_99');

    expect(shard1.shardId).toBe(shard2.shardId);
    expect(shard1.primaryNode).toBeTruthy();
  });
});
