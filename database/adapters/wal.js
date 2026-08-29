/**
 * NEXUSDIST - Write-Ahead Logging (WAL) Engine
 * Implements ARIES-style recovery, Log Sequence Numbers (LSN),
 * transactional redo/undo logging, flush buffers, and checkpoints.
 */

'use strict';

const EventEmitter = require('events');
const crypto = require('crypto');

const WalRecordType = {
  BEGIN: 'BEGIN',
  INSERT: 'INSERT',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  COMMIT: 'COMMIT',
  ABORT: 'ABORT',
  CHECKPOINT_START: 'CHECKPOINT_START',
  CHECKPOINT_END: 'CHECKPOINT_END'
};

class WalRecord {
  constructor(lsn, txId, type, table, beforeImage, afterImage, prevLsn = 0) {
    this.lsn = lsn;
    this.txId = txId;
    this.type = type;
    this.table = table;
    this.beforeImage = beforeImage; // For UNDO rollback
    this.afterImage = afterImage; // For REDO replay
    this.prevLsn = prevLsn;
    this.timestamp = Date.now();
    this.checksum = this._calculateChecksum();
  }

  _calculateChecksum() {
    const str = `${this.lsn}:${this.txId}:${this.type}:${this.table}:${JSON.stringify(this.afterImage)}`;
    return crypto.createHash('md5').update(str).digest('hex').substring(0, 8);
  }
}

class WriteAheadLog extends EventEmitter {
  constructor(options = {}) {
    super();
    this.currentLsn = 0;
    this.flushedLsn = 0;
    this.records = [];
    this.buffer = [];
    this.activeTransactions = new Map(); // txId -> lastLsn
    this.lastCheckpointLsn = 0;
    this.autoFlush = options.autoFlush !== false;
  }

  append(txId, type, table, beforeImage, afterImage) {
    this.currentLsn += 1;
    const lsn = this.currentLsn;
    const prevLsn = this.activeTransactions.get(txId) || 0;

    const record = new WalRecord(lsn, txId, type, table, beforeImage, afterImage, prevLsn);
    this.buffer.push(record);
    this.activeTransactions.set(txId, lsn);

    if (type === WalRecordType.COMMIT || type === WalRecordType.ABORT) {
      this.activeTransactions.delete(txId);
    }

    if (this.autoFlush) {
      this.flush();
    }

    this.emit('wal_appended', record);
    return record;
  }

  flush() {
    if (this.buffer.length === 0) return this.flushedLsn;

    while (this.buffer.length > 0) {
      const record = this.buffer.shift();
      this.records.push(record);
      this.flushedLsn = record.lsn;
    }

    this.emit('wal_flushed', { flushedLsn: this.flushedLsn });
    return this.flushedLsn;
  }

  checkpoint() {
    const startLsn = this.append('SYSTEM', WalRecordType.CHECKPOINT_START, null, null, {
      activeTxIds: Array.from(this.activeTransactions.keys())
    }).lsn;

    this.flush();

    const endLsn = this.append('SYSTEM', WalRecordType.CHECKPOINT_END, null, null, {
      checkpointStartLsn: startLsn
    }).lsn;

    this.flush();
    this.lastCheckpointLsn = startLsn;
    this.emit('checkpoint_completed', { checkpointLsn: startLsn });
    return startLsn;
  }

  /**
   * Replays WAL log for crash recovery
   * Phase 1: Analysis (find dirty pages & active transactions)
   * Phase 2: REDO (bring store up to crash state)
   * Phase 3: UNDO (rollback uncommitted transactions)
   */
  recover(storageEngine) {
    if (!storageEngine) throw new Error('Storage engine reference required for recovery');

    const analysisTx = new Set();
    const redoRecords = [];

    // Phase 1: Analysis from last checkpoint
    let startIdx = 0;
    if (this.lastCheckpointLsn > 0) {
      const chkIdx = this.records.findIndex(r => r.lsn === this.lastCheckpointLsn);
      if (chkIdx !== -1) startIdx = chkIdx;
    }

    for (let i = startIdx; i < this.records.length; i++) {
      const rec = this.records[i];
      if (rec.type === WalRecordType.BEGIN) {
        analysisTx.add(rec.txId);
      } else if (rec.type === WalRecordType.COMMIT || rec.type === WalRecordType.ABORT) {
        analysisTx.delete(rec.txId);
      }
      redoRecords.push(rec);
    }

    // Phase 2: REDO
    let redoneCount = 0;
    for (const rec of redoRecords) {
      if ([WalRecordType.INSERT, WalRecordType.UPDATE, WalRecordType.DELETE].includes(rec.type)) {
        if (rec.type === WalRecordType.INSERT || rec.type === WalRecordType.UPDATE) {
          storageEngine._directPut(rec.table, rec.afterImage);
        } else if (rec.type === WalRecordType.DELETE) {
          storageEngine._directDelete(rec.table, rec.beforeImage ? rec.beforeImage.id : rec.afterImage.id);
        }
        redoneCount += 1;
      }
    }

    // Phase 3: UNDO uncommitted transactions (activeTx)
    let undoneCount = 0;
    for (let i = this.records.length - 1; i >= 0; i--) {
      const rec = this.records[i];
      if (analysisTx.has(rec.txId)) {
        if (rec.type === WalRecordType.INSERT) {
          storageEngine._directDelete(rec.table, rec.afterImage.id);
          undoneCount += 1;
        } else if (rec.type === WalRecordType.UPDATE) {
          storageEngine._directPut(rec.table, rec.beforeImage);
          undoneCount += 1;
        }
      }
    }

    return {
      recovered: true,
      lastLsn: this.currentLsn,
      redoneOperations: redoneCount,
      undoneOperations: undoneCount,
      uncommittedTransactions: Array.from(analysisTx)
    };
  }

  getLogStats() {
    return {
      currentLsn: this.currentLsn,
      flushedLsn: this.flushedLsn,
      recordCount: this.records.length,
      bufferCount: this.buffer.length,
      activeTxCount: this.activeTransactions.size,
      lastCheckpointLsn: this.lastCheckpointLsn
    };
  }
}

module.exports = {
  WalRecordType,
  WalRecord,
  WriteAheadLog
};
