/**
 * NEXUSDIST - Basic Timestamp Ordering (BTO) & Thomas Write Rule
 * Non-locking distributed concurrency control engine.
 * Orders transactions chronologically using assigned timestamps $TS(T)$
 * and maintains Read-Timestamp $RTS(Q)$ and Write-Timestamp $WTS(Q)$ per data item.
 */

'use strict';

class DataItem {
  constructor(key, initialValue = null) {
    this.key = key;
    this.value = initialValue;
    this.rts = 0; // Largest timestamp of any transaction that executed read(item) successfully
    this.wts = 0; // Largest timestamp of any transaction that executed write(item) successfully
  }
}

class TimestampOrderingEngine {
  constructor() {
    this.items = new Map(); // key -> DataItem
    this.abortedTx = new Set();
  }

  _getItem(key) {
    if (!this.items.has(key)) {
      this.items.set(key, new DataItem(key));
    }
    return this.items.get(key);
  }

  /**
   * Execute read(Q) by transaction with timestamp ts
   */
  read(ts, key) {
    const item = this._getItem(key);

    if (ts < item.wts) {
      // Transaction is too old! Data was already overwritten by a younger transaction.
      this.abortedTx.add(ts);
      throw new Error(`BTO Conflict: Transaction with TS=${ts} read too late (item WTS=${item.wts}). ABORT.`);
    }

    // Advance RTS
    item.rts = Math.max(item.rts, ts);
    return { success: true, value: item.value, rts: item.rts };
  }

  /**
   * Execute write(Q, value) by transaction with timestamp ts
   * Applies Thomas Write Rule to safely ignore obsolete writes.
   */
  write(ts, key, value) {
    const item = this._getItem(key);

    if (ts < item.rts) {
      // A younger transaction already read the older value!
      this.abortedTx.add(ts);
      throw new Error(`BTO Conflict: Transaction with TS=${ts} write violated RTS=${item.rts}. ABORT.`);
    }

    if (ts < item.wts) {
      // Thomas Write Rule: Obsolete write can be safely ignored without aborting transaction!
      return { success: true, ignoredObsoleteWrite: true, wts: item.wts };
    }

    // Normal write
    item.value = value;
    item.wts = ts;
    return { success: true, ignoredObsoleteWrite: false, wts: item.wts };
  }

  getSnapshot() {
    const itemsSummary = {};
    for (const [k, v] of this.items.entries()) {
      itemsSummary[k] = { value: v.value, rts: v.rts, wts: v.wts };
    }
    return {
      totalItems: this.items.size,
      abortedTransactionsCount: this.abortedTx.size,
      items: itemsSummary
    };
  }
}

module.exports = {
  DataItem,
  TimestampOrderingEngine
};
