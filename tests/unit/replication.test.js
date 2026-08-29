/**
 * Unit Tests - Database Master-Replica Replication Engine
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { ReplicationManager } = require('../../database/adapters/replication-manager');

describe('Database Replication Engine Tests', () => {
  it('should register replicas and record binlog entries', async () => {
    const repl = new ReplicationManager('db-master-01');
    const r1 = repl.registerReplica('db-replica-01', '127.0.0.1', 5433, 'ASYNC', 10);

    const entry = await repl.appendAndReplicate('INSERT', 'users', { id: 'usr_1', email: 'test@domain.com' });

    expect(entry.sequence).toBe(1);
    expect(repl.binlog.length).toBe(1);

    // Allow simulated lag tick
    await new Promise(r => setTimeout(r, 60));

    expect(r1.lastAppliedSequence).toBe(1);
    expect(r1.store.get('users').get('usr_1').email).toBe('test@domain.com');

    repl.destroy();
  });

  it('should promote replica to master on leader failover', async () => {
    const repl = new ReplicationManager('master-node-alpha');
    repl.registerReplica('replica-node-beta', '127.0.0.1', 5433, 'ASYNC', 0);

    await repl.appendAndReplicate('INSERT', 'tasks', { id: 'tsk_101', status: 'QUEUED' });

    const failoverResult = repl.promoteReplicaToMaster('replica-node-beta');
    expect(failoverResult.newMaster).toBe('replica-node-beta');
    expect(failoverResult.oldMaster).toBe('master-node-alpha');
    expect(repl.masterNodeId).toBe('replica-node-beta');

    repl.destroy();
  });
});
