/**
 * Unit Tests - Distributed Lock Manager (DLM)
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { DistributedLockManager } = require('../../shared/locks');

describe('Distributed Lock Manager Tests', () => {
  it('should successfully acquire an available lock and assign fencing token', async () => {
    const dlm = new DistributedLockManager({ defaultLeaseMs: 2000 });
    const lock = await dlm.acquire('resource:order:101', 'worker-1');

    expect(lock.resource).toBe('resource:order:101');
    expect(lock.holderId).toBe('worker-1');
    expect(lock.fencingToken).toBeGreaterThan(0);
    expect(dlm.isLocked('resource:order:101')).toBe(true);

    dlm.destroy();
  });

  it('should support reentrant locks for the same holder', async () => {
    const dlm = new DistributedLockManager();
    const l1 = await dlm.acquire('res:shared', 'thread-A');
    const l2 = await dlm.acquire('res:shared', 'thread-A');

    expect(l2.reentrancyCount).toBe(2);
    expect(l1.fencingToken).toBe(l2.fencingToken);

    dlm.release('res:shared', 'thread-A');
    expect(dlm.isLocked('res:shared')).toBe(true);

    dlm.release('res:shared', 'thread-A');
    expect(dlm.isLocked('res:shared')).toBe(false);

    dlm.destroy();
  });

  it('should prevent different holder from acquiring held lock', async () => {
    const dlm = new DistributedLockManager({ acquireTimeoutMs: 100 });
    await dlm.acquire('res:exclusive', 'holder-1');

    let errorThrown = false;
    try {
      await dlm.acquire('res:exclusive', 'holder-2');
    } catch (err) {
      errorThrown = true;
      expect(err.code).toBe('LOCK_ACQUIRE_TIMEOUT');
    }

    expect(errorThrown).toBe(true);
    dlm.destroy();
  });

  it('should grant lock to waiting queued holder upon release', async () => {
    const dlm = new DistributedLockManager({ acquireTimeoutMs: 1000 });
    await dlm.acquire('res:queue-test', 'first-holder');

    const secondPromise = dlm.acquire('res:queue-test', 'second-holder');

    setTimeout(() => {
      dlm.release('res:queue-test', 'first-holder');
    }, 50);

    const secondLock = await secondPromise;
    expect(secondLock.holderId).toBe('second-holder');
    expect(secondLock.fencingToken).toBeGreaterThan(0);

    dlm.destroy();
  });
});
