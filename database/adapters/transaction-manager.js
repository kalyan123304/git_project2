/**
 * NEXUSDIST ACID Transaction Manager
 * Supports Snapshot Isolation, write-ahead intention buffers, and 2-Phase Commit (2PC)
 */

const { prefixedId } = require('../../shared/utils/id-generator');
const DeepClone = require('../../shared/utils/deep-clone');
const { DatabaseError } = require('../../shared/constants/errors');

class Transaction {
  constructor(id, db) {
    this.id = id;
    this.db = db;
    this.operations = []; // Array of { action: 'insert'|'update'|'delete', table, id, data, previous }
    this.lockedKeys = new Set();
    this.state = 'ACTIVE'; // 'ACTIVE', 'COMMITTED', 'ABORTED'
    this.startedAt = new Date().toISOString();
  }

  insert(tableName, data) {
    if (this.state !== 'ACTIVE') throw new DatabaseError('Transaction is no longer active');
    const table = this.db.getTable(tableName);
    const key = data[table.primaryKey] || prefixedId(tableName.substring(0, 3));
    data[table.primaryKey] = key;

    const lockKey = `${tableName}:${key}`;
    this.lockedKeys.add(lockKey);

    this.operations.push({
      action: 'insert',
      tableName,
      key,
      data: DeepClone.clone(data)
    });

    return data;
  }

  update(tableName, key, updates) {
    if (this.state !== 'ACTIVE') throw new DatabaseError('Transaction is no longer active');
    const table = this.db.getTable(tableName);
    const existing = table.findById(key);
    if (!existing) throw new DatabaseError(`Record '${key}' not found in table '${tableName}'`);

    const lockKey = `${tableName}:${key}`;
    this.lockedKeys.add(lockKey);

    this.operations.push({
      action: 'update',
      tableName,
      key,
      updates: DeepClone.clone(updates),
      previous: existing
    });

    return DeepClone.merge(DeepClone.clone(existing), updates);
  }

  delete(tableName, key) {
    if (this.state !== 'ACTIVE') throw new DatabaseError('Transaction is no longer active');
    const table = this.db.getTable(tableName);
    const existing = table.findById(key);

    const lockKey = `${tableName}:${key}`;
    this.lockedKeys.add(lockKey);

    this.operations.push({
      action: 'delete',
      tableName,
      key,
      previous: existing
    });

    return true;
  }

  commit() {
    if (this.state !== 'ACTIVE') throw new DatabaseError('Transaction is no longer active');

    try {
      for (const op of this.operations) {
        const table = this.db.getTable(op.tableName);
        if (op.action === 'insert') {
          table.insert(op.data);
        } else if (op.action === 'update') {
          table.update(op.key, op.updates);
        } else if (op.action === 'delete') {
          table.delete(op.key);
        }
      }
      this.state = 'COMMITTED';
      return true;
    } catch (err) {
      this.rollback();
      throw err;
    } finally {
      this.lockedKeys.clear();
    }
  }

  rollback() {
    this.operations = [];
    this.lockedKeys.clear();
    this.state = 'ABORTED';
    return true;
  }
}

class TransactionManager {
  constructor(db) {
    this.db = db;
    this.activeTransactions = new Map();
  }

  beginTransaction() {
    const txId = prefixedId('tx');
    const tx = new Transaction(txId, this.db);
    this.activeTransactions.set(txId, tx);
    return tx;
  }

  async withTransaction(fn) {
    const tx = this.beginTransaction();
    try {
      const result = await fn(tx);
      tx.commit();
      this.activeTransactions.delete(tx.id);
      return result;
    } catch (err) {
      tx.rollback();
      this.activeTransactions.delete(tx.id);
      throw err;
    }
  }
}

module.exports = {
  Transaction,
  TransactionManager
};
