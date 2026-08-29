/**
 * NEXUSDIST - Multi-Version Concurrency Control (MVCC) Engine
 * Implements Snapshot Isolation (SI) and Repeatable Read transactions.
 * Maintains tuple version chains (xmin, xmax), ReadViews with active transaction snapshots,
 * undo logs, and first-committer-wins write conflict detection.
 */

'use strict';

const { getLogger } = require('../../shared/utils/logger');
const logger = getLogger('db:mvcc');

class TupleVersion {
  constructor(rowId, data, xmin, xmax = null, prevVersion = null) {
    this.rowId = rowId;
    this.data = data;
    this.xmin = xmin;               // Transaction ID that created this version
    this.xmax = xmax;               // Transaction ID that deleted/superseded this version
    this.prevVersion = prevVersion; // Pointer to older version (undo chain)
    this.createdAt = Date.now();
  }
}

class ReadView {
  constructor(viewTxId, activeTxIds = [], lowWatermark = 0, highWatermark = 0) {
    this.viewTxId = viewTxId;
    this.activeTxIds = new Set(activeTxIds); // Transactions running concurrently when ReadView was created
    this.lowWatermark = lowWatermark;        // All txIds < lowWatermark are committed
    this.highWatermark = highWatermark;      // All txIds >= highWatermark are uncommitted / in the future
  }

  /**
   * Determine visibility of a tuple version for this snapshot ReadView
   */
  isVisible(version) {
    if (!version) return false;

    // 1. If created by self
    if (version.xmin === this.viewTxId) {
      // If deleted by self, it's invisible; otherwise visible
      return version.xmax === null || version.xmax !== this.viewTxId;
    }

    // 2. If created in future (>= highWatermark) or was active when snapshot taken
    if (version.xmin >= this.highWatermark || this.activeTxIds.has(version.xmin)) {
      return false; // Creator transaction not yet committed when snapshot was established
    }

    // 3. Creator committed before snapshot. Now check if it was deleted/superseded:
    if (version.xmax === null) {
      return true; // Still active
    }

    // If deleted by self
    if (version.xmax === this.viewTxId) {
      return false; // Deleted in current transaction
    }

    // If deleter was active at snapshot or in future, the deletion is not visible yet!
    if (version.xmax >= this.highWatermark || this.activeTxIds.has(version.xmax)) {
      return true; // Deletion happened concurrently, version is still visible to snapshot
    }

    return false; // Deleter already committed before snapshot
  }
}

class MVCCEngine {
  constructor() {
    this.globalTxIdCounter = 100;
    this.activeTransactions = new Map(); // txId -> { txId, state, writeSet: Set(rowId) }
    this.tableChains = new Map();        // rowId -> newest TupleVersion
    this.committedTxIds = new Set();
  }

  beginTransaction() {
    this.globalTxIdCounter++;
    const txId = this.globalTxIdCounter;

    const activeList = Array.from(this.activeTransactions.keys());
    const lowWatermark = activeList.length > 0 ? Math.min(...activeList) : txId;
    const highWatermark = txId;

    const readView = new ReadView(txId, activeList, lowWatermark, highWatermark);
    this.activeTransactions.set(txId, {
      txId,
      state: 'ACTIVE',
      readView,
      writeSet: new Map(), // rowId -> new TupleVersion
      startedAt: Date.now()
    });

    return { txId, readView };
  }

  read(txId, rowId) {
    const tx = this.activeTransactions.get(txId);
    if (!tx) throw new Error(`Transaction ${txId} not found or inactive`);

    // Check local uncommitted writes first
    if (tx.writeSet.has(rowId)) {
      const localVer = tx.writeSet.get(rowId);
      return localVer.xmax === txId ? null : localVer.data;
    }

    // Traverse version chain backwards
    let currentVer = this.tableChains.get(rowId);
    while (currentVer) {
      if (tx.readView.isVisible(currentVer)) {
        return currentVer.data;
      }
      currentVer = currentVer.prevVersion;
    }

    return null; // Row does not exist in this snapshot
  }

  insert(txId, rowId, data) {
    const tx = this.activeTransactions.get(txId);
    if (!tx) throw new Error(`Transaction ${txId} not found`);

    const version = new TupleVersion(rowId, data, txId, null, null);
    tx.writeSet.set(rowId, version);
    return version;
  }

  update(txId, rowId, data) {
    const tx = this.activeTransactions.get(txId);
    if (!tx) throw new Error(`Transaction ${txId} not found`);

    const currentHead = this.tableChains.get(rowId);
    if (currentHead && currentHead.xmax !== null && currentHead.xmax !== txId) {
      // First-Committer-Wins conflict: another transaction already modified this row
      throw new Error(`MVCC Write-Write Conflict on row ${rowId} (concurrent modification by tx ${currentHead.xmax})`);
    }

    const newVersion = new TupleVersion(rowId, data, txId, null, currentHead);
    tx.writeSet.set(rowId, newVersion);
    return newVersion;
  }

  delete(txId, rowId) {
    const tx = this.activeTransactions.get(txId);
    if (!tx) throw new Error(`Transaction ${txId} not found`);

    const currentHead = this.tableChains.get(rowId);
    const tombstone = new TupleVersion(rowId, null, txId, txId, currentHead);
    tx.writeSet.set(rowId, tombstone);
    return true;
  }

  commit(txId) {
    const tx = this.activeTransactions.get(txId);
    if (!tx) throw new Error(`Transaction ${txId} not found`);

    // Apply writeSet to global version chains
    for (const [rowId, newVersion] of tx.writeSet.entries()) {
      const oldHead = this.tableChains.get(rowId);
      if (oldHead && newVersion.prevVersion === oldHead) {
        oldHead.xmax = txId; // Mark older version as superseded by this txId
      }
      this.tableChains.set(rowId, newVersion);
    }

    this.committedTxIds.add(txId);
    this.activeTransactions.delete(txId);
    logger.debug(`MVCC Transaction ${txId} committed (${tx.writeSet.size} writes)`);
    return true;
  }

  rollback(txId) {
    this.activeTransactions.delete(txId);
    logger.debug(`MVCC Transaction ${txId} rolled back`);
    return true;
  }

  vacuum() {
    // Purge old versions that are no longer visible to ANY active transaction
    const activeList = Array.from(this.activeTransactions.keys());
    const minActiveTxId = activeList.length > 0 ? Math.min(...activeList) : this.globalTxIdCounter;

    let purgedCount = 0;
    for (const [rowId, head] of this.tableChains.entries()) {
      let cur = head;
      let prev = null;

      while (cur) {
        if (cur.xmax !== null && cur.xmax < minActiveTxId && prev !== null) {
          // Sever dead history chain
          prev.prevVersion = null;
          purgedCount++;
          break;
        }
        prev = cur;
        cur = cur.prevVersion;
      }
    }

    return { purgedVersionsCount: purgedCount };
  }
}

module.exports = {
  TupleVersion,
  ReadView,
  MVCCEngine
};
