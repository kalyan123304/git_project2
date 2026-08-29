/**
 * Unit Tests - Write-Ahead Logging (WAL) & ARIES Crash Recovery
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { WriteAheadLog, WalRecordType } = require('../../database/adapters/wal');

describe('Write-Ahead Logging (WAL) Recovery Tests', () => {
  it('should append log records with monotonic LSN numbers', () => {
    const wal = new WriteAheadLog();
    const r1 = wal.append('tx_1', WalRecordType.BEGIN, 'users', null, null);
    const r2 = wal.append('tx_1', WalRecordType.INSERT, 'users', null, { id: 'u1', name: 'Alice' });
    const r3 = wal.append('tx_1', WalRecordType.COMMIT, 'users', null, null);

    expect(r1.lsn).toBe(1);
    expect(r2.lsn).toBe(2);
    expect(r3.lsn).toBe(3);
    expect(wal.flushedLsn).toBe(3);
  });

  it('should create valid checkpoint markers', () => {
    const wal = new WriteAheadLog();
    wal.append('tx_1', WalRecordType.BEGIN, 'tasks', null, null);
    const chkLsn = wal.checkpoint();

    expect(chkLsn).toBeGreaterThan(0);
    expect(wal.lastCheckpointLsn).toBe(chkLsn);
  });

  it('should recover state via REDO and UNDO uncommitted transactions on crash', () => {
    const wal = new WriteAheadLog();

    const mockStorage = {
      store: new Map(),
      _directPut(table, record) { this.store.set(record.id, record); },
      _directDelete(table, id) { this.store.delete(id); }
    };

    // Tx 1: Committed
    wal.append('tx_1', WalRecordType.BEGIN, 'users', null, null);
    wal.append('tx_1', WalRecordType.INSERT, 'users', null, { id: 'u1', name: 'Alice' });
    wal.append('tx_1', WalRecordType.COMMIT, 'users', null, null);

    // Tx 2: Uncommitted (simulated crash before commit)
    wal.append('tx_2', WalRecordType.BEGIN, 'users', null, null);
    wal.append('tx_2', WalRecordType.INSERT, 'users', null, { id: 'u2', name: 'Bob (Uncommitted)' });

    const recoveryReport = wal.recover(mockStorage);

    expect(recoveryReport.recovered).toBe(true);
    expect(recoveryReport.uncommittedTransactions).toContain('tx_2');
    expect(mockStorage.store.has('u1')).toBe(true);
    expect(mockStorage.store.has('u2')).toBe(false); // Rolled back via UNDO
  });
});
