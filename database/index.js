/**
 * NEXUSDIST Centralized Database Instance Manager
 */

const MemoryTable = require('./adapters/memory-store');
const { TransactionManager } = require('./adapters/transaction-manager');
const ConnectionPool = require('./adapters/pool-simulator');
const { getLogger } = require('../shared/utils/logger');

class DatabaseManager {
  constructor() {
    this.logger = getLogger('database');
    this.tables = new Map();
    this.pool = new ConnectionPool({ maxConnections: 25, minConnections: 5 });
    this.transactionManager = new TransactionManager(this);
    this.queryLogs = [];
    this.maxQueryLogs = 1000;

    // Initialize core schema tables
    this._initializeTables();
  }

  _initializeTables() {
    const tableNames = [
      'users',
      'tasks',
      'logs',
      'metrics',
      'alerts',
      'services',
      'queues',
      'traces',
      'audit_logs',
      'sessions'
    ];

    for (const name of tableNames) {
      const table = new MemoryTable(name);
      this.tables.set(name, table);
    }

    // Create default indexes
    this.getTable('users').createIndex('email');
    this.getTable('users').createIndex('username');
    this.getTable('tasks').createIndex('status');
    this.getTable('tasks').createIndex('priority');
    this.getTable('alerts').createIndex('severity');
    this.getTable('alerts').createIndex('status');
    this.getTable('logs').createIndex('level');
    this.getTable('logs').createIndex('service');

    this.logger.info(`Initialized database schema with ${this.tables.size} tables`);
  }

  getTable(name) {
    if (!this.tables.has(name)) {
      const table = new MemoryTable(name);
      this.tables.set(name, table);
    }
    return this.tables.get(name);
  }

  logQuery(table, operation, durationMs, resultCount) {
    this.queryLogs.unshift({
      id: `${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      table,
      operation,
      durationMs: Math.round(durationMs * 100) / 100,
      resultCount,
      timestamp: new Date().toISOString()
    });

    if (this.queryLogs.length > this.maxQueryLogs) {
      this.queryLogs.pop();
    }
  }

  getQueryLogs(limit = 50) {
    return this.queryLogs.slice(0, limit);
  }

  getStats() {
    const tableStats = {};
    let totalRecords = 0;

    for (const [name, table] of this.tables.entries()) {
      const count = table.count();
      totalRecords += count;
      tableStats[name] = {
        name,
        recordCount: count,
        indexes: Array.from(table.indexes.keys()),
        version: table.version
      };
    }

    return {
      status: 'ONLINE',
      totalTables: this.tables.size,
      totalRecords,
      pool: this.pool.getSnapshot(),
      tables: tableStats,
      recentQueries: this.queryLogs.slice(0, 10)
    };
  }
}

const defaultDatabase = new DatabaseManager();

module.exports = {
  DatabaseManager,
  database: defaultDatabase
};
