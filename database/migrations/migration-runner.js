/**
 * NEXUSDIST - Database Migration Runner
 * Executes tracked database schema migrations with up/down rollbacks and state management.
 */

'use strict';

const EventEmitter = require('events');

class MigrationRunner extends EventEmitter {
  constructor(database) {
    super();
    this.database = database;
    this.migrations = [];
    this.appliedMigrations = new Set();
  }

  register(migration) {
    if (!migration.id || typeof migration.up !== 'function') {
      throw new Error('Migration must have an id and up function');
    }
    this.migrations.push(migration);
    this.migrations.sort((a, b) => a.id.localeCompare(b.id));
  }

  async initMigrationTable() {
    if (!this.database.hasTable('_migrations')) {
      this.database.createTable('_migrations', {
        primaryKey: 'id',
        fields: {
          id: { type: 'string', required: true },
          name: { type: 'string', required: true },
          appliedAt: { type: 'number', default: () => Date.now() }
        }
      });
    }

    const applied = this.database.find('_migrations', {});
    this.appliedMigrations = new Set(applied.map(m => m.id));
  }

  async migrateUp() {
    await this.initMigrationTable();
    const executed = [];

    for (const migration of this.migrations) {
      if (!this.appliedMigrations.has(migration.id)) {
        this.emit('migration_start', { id: migration.id, name: migration.name });
        try {
          await migration.up(this.database);
          this.database.insert('_migrations', {
            id: migration.id,
            name: migration.name,
            appliedAt: Date.now()
          });
          this.appliedMigrations.add(migration.id);
          executed.push(migration.id);
          this.emit('migration_success', { id: migration.id, name: migration.name });
        } catch (err) {
          this.emit('migration_error', { id: migration.id, error: err.message });
          throw err;
        }
      }
    }

    return {
      status: 'SUCCESS',
      appliedCount: executed.length,
      appliedMigrations: executed
    };
  }

  async migrateDown() {
    await this.initMigrationTable();
    const reversed = [...this.migrations].reverse();
    const rolledBack = [];

    for (const migration of reversed) {
      if (this.appliedMigrations.has(migration.id) && typeof migration.down === 'function') {
        this.emit('rollback_start', { id: migration.id, name: migration.name });
        try {
          await migration.down(this.database);
          this.database.delete('_migrations', migration.id);
          this.appliedMigrations.delete(migration.id);
          rolledBack.push(migration.id);
          this.emit('rollback_success', { id: migration.id, name: migration.name });
        } catch (err) {
          this.emit('rollback_error', { id: migration.id, error: err.message });
          throw err;
        }
      }
    }

    return {
      status: 'ROLLED_BACK',
      rolledBackCount: rolledBack.length,
      rolledBackMigrations: rolledBack
    };
  }

  getStatus() {
    return {
      totalRegistered: this.migrations.length,
      appliedCount: this.appliedMigrations.size,
      pendingCount: this.migrations.length - this.appliedMigrations.size,
      appliedIds: Array.from(this.appliedMigrations)
    };
  }
}

module.exports = MigrationRunner;
