/**
 * NEXUSDIST - Google Percolator Distributed Transaction Engine
 * Implements Peng & Dabek (OSDI 2010) Percolator Transaction Protocol:
 * Decentralized Snapshot Isolation with Primary & Secondary lock records,
 * prewrite phase, and two-phase commit without centralized lock managers.
 */

'use strict';

const { getLogger } = require('../../shared/utils/logger');
const logger = getLogger('db:percolator');

class PercolatorCell {
  constructor() {
    this.data = new Map();  // startTs -> value
    this.lock = null;       // { startTs, primaryKey, isPrimary, ttl }
    this.write = new Map(); // commitTs -> startTs (points to data version)
  }
}

class PercolatorStore {
  constructor() {
    this.cells = new Map(); // rowKey -> PercolatorCell
    this.globalTs = 1000;
  }

  getTimestamp() {
    this.globalTs++;
    return this.globalTs;
  }

  _getCell(key) {
    if (!this.cells.has(key)) {
      this.cells.set(key, new PercolatorCell());
    }
    return this.cells.get(key);
  }

  /**
   * Percolator Read: Reads newest committed write timestamp <= startTs
   */
  read(key, startTs) {
    const cell = this._getCell(key);

    // 1. Check for conflicting active lock with startTs' <= startTs
    if (cell.lock && cell.lock.startTs <= startTs) {
      throw new Error(`Percolator Conflict: Key '${key}' is locked by active transaction with TS=${cell.lock.startTs}`);
    }

    // 2. Find newest write commitTs <= startTs
    let latestCommitTs = 0;
    for (const commitTs of cell.write.keys()) {
      if (commitTs <= startTs && commitTs > latestCommitTs) {
        latestCommitTs = commitTs;
      }
    }

    if (latestCommitTs === 0) return null; // No visible version

    const targetStartTs = cell.write.get(latestCommitTs);
    return cell.data.get(targetStartTs);
  }

  /**
   * Percolator Prewrite: Places lock on row (Primary or Secondary)
   */
  prewrite(key, value, startTs, primaryKey) {
    const cell = this._getCell(key);

    // 1. Check Write-Write conflict (any write committed after our startTs)
    for (const commitTs of cell.write.keys()) {
      if (commitTs >= startTs) {
        throw new Error(`Percolator Write-Write Conflict on key '${key}': committed at ${commitTs} >= startTs ${startTs}`);
      }
    }

    // 2. Check if already locked by any active transaction
    if (cell.lock) {
      throw new Error(`Percolator Lock Conflict: Key '${key}' is already locked`);
    }

    // 3. Write data at startTs and acquire lock
    cell.data.set(startTs, value);
    cell.lock = {
      startTs,
      primaryKey,
      isPrimary: (key === primaryKey),
      acquiredAt: Date.now()
    };

    return true;
  }

  /**
   * Percolator Commit: Commits Primary lock first, then rolls out Secondary commits
   */
  commit(key, startTs, commitTs) {
    const cell = this._getCell(key);

    if (!cell.lock || cell.lock.startTs !== startTs) {
      throw new Error(`Commit failed: Lock missing or superseded on key '${key}'`);
    }

    // Move from lock to committed write record
    cell.write.set(commitTs, startTs);
    cell.lock = null; // Release lock

    return true;
  }

  rollback(key, startTs) {
    const cell = this._getCell(key);
    if (cell.lock && cell.lock.startTs === startTs) {
      cell.lock = null;
      cell.data.delete(startTs);
    }
  }
}

class PercolatorTxCoordinator {
  constructor(store) {
    this.store = store;
  }

  async executeTransaction(mutations = []) {
    if (mutations.length === 0) return { success: true };

    const startTs = this.store.getTimestamp();
    const primaryKey = mutations[0].key;

    logger.info(`Starting Percolator Transaction (startTs=${startTs}, primary='${primaryKey}')`);

    // 1. Prewrite Phase: Primary Key First
    try {
      this.store.prewrite(primaryKey, mutations[0].value, startTs, primaryKey);

      // Prewrite Secondary Keys
      for (let i = 1; i < mutations.length; i++) {
        this.store.prewrite(mutations[i].key, mutations[i].value, startTs, primaryKey);
      }
    } catch (err) {
      logger.warn(`Prewrite failed: ${err.message}. Rolling back.`);
      for (const m of mutations) {
        this.store.rollback(m.key, startTs);
      }
      throw err;
    }

    // 2. Commit Phase: Primary Key First
    const commitTs = this.store.getTimestamp();

    this.store.commit(primaryKey, startTs, commitTs);
    logger.info(`Percolator Primary Key '${primaryKey}' COMMITTED at commitTs=${commitTs}! Tx officially committed.`);

    // Commit Secondaries (can happen asynchronously)
    for (let i = 1; i < mutations.length; i++) {
      this.store.commit(mutations[i].key, startTs, commitTs);
    }

    return {
      success: true,
      startTs,
      commitTs,
      keysCount: mutations.length
    };
  }
}

module.exports = {
  PercolatorCell,
  PercolatorStore,
  PercolatorTxCoordinator
};
