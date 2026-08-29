/**
 * NEXUSDIST - Strict Two-Phase Locking (S2PL) & Deadlock Detection Engine
 * Implements Shared (S) and Exclusive (X) row locks, lock queues,
 * and background Deadlock Detection using Wait-For Graph (WFG) Tarjan/DFS cycle detection.
 */

'use strict';

const { getLogger } = require('../../shared/utils/logger');
const logger = getLogger('db:s2pl');

const LockMode = {
  SHARED: 'SHARED',         // Read lock (multiple readers allowed)
  EXCLUSIVE: 'EXCLUSIVE'    // Write lock (single writer, zero readers)
};

class LockRequest {
  constructor(txId, rowId, mode) {
    this.txId = txId;
    this.rowId = rowId;
    this.mode = mode;
    this.granted = false;
    this.requestedAt = Date.now();
  }
}

class Strict2PLEngine {
  constructor() {
    this.lockTable = new Map();         // rowId -> { holders: Set(txId), mode: LockMode, queue: Array<LockRequest> }
    this.txHeldLocks = new Map();       // txId -> Set(rowId)
    this.waitForGraph = new Map();      // txId -> Set(waitingOnTxId)
  }

  acquireLock(txId, rowId, mode = LockMode.SHARED) {
    if (!this.txHeldLocks.has(txId)) {
      this.txHeldLocks.set(txId, new Set());
    }

    let entry = this.lockTable.get(rowId);
    if (!entry) {
      entry = { holders: new Set([txId]), mode, queue: [] };
      this.lockTable.set(rowId, entry);
      this.txHeldLocks.get(txId).add(rowId);
      return { granted: true };
    }

    // If already holds exclusive or compatible shared lock
    if (entry.holders.has(txId)) {
      if (entry.mode === LockMode.EXCLUSIVE || mode === LockMode.SHARED) {
        return { granted: true }; // Already held
      }
      // Upgrade from SHARED to EXCLUSIVE
      if (entry.holders.size === 1) {
        entry.mode = LockMode.EXCLUSIVE;
        return { granted: true };
      }
    }

    // Check lock compatibility
    if (entry.queue.length === 0 && entry.mode === LockMode.SHARED && mode === LockMode.SHARED) {
      entry.holders.add(txId);
      this.txHeldLocks.get(txId).add(rowId);
      return { granted: true };
    }

    // Conflict: Must wait in queue
    const req = new LockRequest(txId, rowId, mode);
    entry.queue.push(req);

    // Update Wait-For Graph: txId waits for all current holders of rowId
    if (!this.waitForGraph.has(txId)) {
      this.waitForGraph.set(txId, new Set());
    }
    for (const holder of entry.holders) {
      if (holder !== txId) {
        this.waitForGraph.get(txId).add(holder);
      }
    }

    // Check for Deadlock cycle immediately
    const deadlockVictim = this.detectDeadlock();
    if (deadlockVictim === txId) {
      // Abort self
      this._cancelRequest(txId, rowId);
      throw new Error(`Deadlock detected: transaction ${txId} chosen as victim and aborted`);
    }

    return { granted: false, request: req };
  }

  releaseAllLocks(txId) {
    const heldRows = this.txHeldLocks.get(txId) || new Set();

    for (const rowId of heldRows) {
      const entry = this.lockTable.get(rowId);
      if (!entry) continue;

      entry.holders.delete(txId);

      // Grant queued requests if possible
      if (entry.holders.size === 0 && entry.queue.length > 0) {
        const nextReq = entry.queue.shift();
        entry.holders.add(nextReq.txId);
        entry.mode = nextReq.mode;
        nextReq.granted = true;

        if (this.txHeldLocks.has(nextReq.txId)) {
          this.txHeldLocks.get(nextReq.txId).add(rowId);
        }

        // If next was SHARED, grant all subsequent SHARED requests in queue
        if (entry.mode === LockMode.SHARED) {
          while (entry.queue.length > 0 && entry.queue[0].mode === LockMode.SHARED) {
            const sharedReq = entry.queue.shift();
            entry.holders.add(sharedReq.txId);
            sharedReq.granted = true;
            if (this.txHeldLocks.has(sharedReq.txId)) {
              this.txHeldLocks.get(sharedReq.txId).add(rowId);
            }
          }
        }
      } else if (entry.holders.size === 0 && entry.queue.length === 0) {
        this.lockTable.delete(rowId);
      }
    }

    this.txHeldLocks.delete(txId);
    this.waitForGraph.delete(txId);

    // Clean edges pointing to released txId
    for (const waits of this.waitForGraph.values()) {
      waits.delete(txId);
    }
  }

  _cancelRequest(txId, rowId) {
    const entry = this.lockTable.get(rowId);
    if (entry) {
      entry.queue = entry.queue.filter(r => r.txId !== txId);
    }
    this.waitForGraph.delete(txId);
  }

  /**
   * Cycle detection on the Wait-For Graph using DFS
   */
  detectDeadlock() {
    const visited = new Set();
    const recStack = new Set();

    const dfs = (node, path) => {
      visited.add(node);
      recStack.add(node);
      path.push(node);

      const neighbors = this.waitForGraph.get(node) || new Set();
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          const cycle = dfs(neighbor, path);
          if (cycle) return cycle;
        } else if (recStack.has(neighbor)) {
          // Cycle found!
          const cycleStartIdx = path.indexOf(neighbor);
          return path.slice(cycleStartIdx);
        }
      }

      recStack.delete(node);
      path.pop();
      return null;
    };

    for (const txId of this.waitForGraph.keys()) {
      if (!visited.has(txId)) {
        const cycle = dfs(txId, []);
        if (cycle) {
          logger.warn(`DEADLOCK DETECTED among transactions: ${cycle.join(' -> ')} -> ${cycle[0]}`);
          // Pick the youngest transaction in the cycle as victim
          return cycle[cycle.length - 1];
        }
      }
    }

    return null;
  }
}

module.exports = {
  LockMode,
  LockRequest,
  Strict2PLEngine
};
