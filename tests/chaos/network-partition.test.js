/**
 * Chaos Engineering Suite - Network Partition & Quorum Resilience
 * Validates consistency, split-brain avoidance, and read repair under network partitions
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { QuorumCoordinator, ConsistencyLevel } = require('../../shared/quorum/quorum-system');

describe('Chaos Engineering - Network Partition Resilience', () => {
  it('should tolerate minority partition failure during QUORUM writes (N=5, W=QUORUM)', async () => {
    const coordinator = new QuorumCoordinator({ replicationFactor: 5 });
    for (let i = 1; i <= 5; i++) {
      coordinator.addReplica(`node-${i}`, `10.0.0.${i}`);
    }

    // Partition minority nodes (node-4, node-5)
    coordinator.replicas.get('node-4').isOnline = false;
    coordinator.replicas.get('node-5').isOnline = false;

    // Majority (nodes 1, 2, 3) must successfully achieve write quorum (3 / 5)
    const writeResult = await coordinator.write('cluster_config', { active: true }, ConsistencyLevel.QUORUM);
    expect(writeResult.success).toBe(true);
    expect(writeResult.nodesAcknowledged >= 3).toBe(true);

    // Verify read quorum succeeds from active partition
    const readResult = await coordinator.read('cluster_config', ConsistencyLevel.QUORUM);
    expect(readResult.success).toBe(true);
    expect(readResult.value.active).toBe(true);
  });

  it('should fail write when majority partition is lost under ALL or strict QUORUM', async () => {
    const coordinator = new QuorumCoordinator({ replicationFactor: 5 });
    for (let i = 1; i <= 5; i++) {
      coordinator.addReplica(`node-${i}`, `10.0.0.${i}`);
    }

    // Isolate 3 nodes out of 5 (leaving only 2 nodes online)
    coordinator.replicas.get('node-1').isOnline = false;
    coordinator.replicas.get('node-2').isOnline = false;
    coordinator.replicas.get('node-3').isOnline = false;

    // Write should fail because 2 < quorum threshold (3)
    let writeFailed = false;
    try {
      const res = await coordinator.write('data_key', 'test_val', ConsistencyLevel.QUORUM);
      if (!res.success) writeFailed = true;
    } catch (e) {
      writeFailed = true;
    }

    expect(writeFailed).toBe(true);
  });

  it('should heal partitioned nodes via hinted handoff / replica synchronization upon reconnection', async () => {
    const coordinator = new QuorumCoordinator({ replicationFactor: 3 });
    coordinator.addReplica('replica-1', '10.0.0.1');
    coordinator.addReplica('replica-2', '10.0.0.2');
    coordinator.addReplica('replica-3', '10.0.0.3');

    // Partition replica-3
    coordinator.replicas.get('replica-3').isOnline = false;

    await coordinator.write('user_session_42', { authenticated: true }, ConsistencyLevel.QUORUM);

    // Reconnect replica-3
    coordinator.replicas.get('replica-3').isOnline = true;
    await coordinator.deliverHints('replica-3');

    // Replica 3 now has the updated value
    const valOnReplica3 = coordinator.replicas.get('replica-3').read('user_session_42');
    expect(valOnReplica3 !== null).toBe(true);
    expect(valOnReplica3.value.authenticated).toBe(true);
  });
});
