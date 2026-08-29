/**
 * Migration 002: Add Secondary B+ Tree & Hash Indexes for Query Optimization
 */

'use strict';

module.exports = {
  id: '002_add_secondary_indexes',
  name: 'Add secondary composite & hash indexes',
  async up(database) {
    if (database.indexManager) {
      database.indexManager.ensureIndex('users', 'email', { unique: true });
      database.indexManager.ensureIndex('users', 'role', { unique: false });
      database.indexManager.ensureIndex('tasks', 'status', { unique: false });
      database.indexManager.ensureIndex('tasks', 'priority', { unique: false });
      database.indexManager.ensureIndex('tasks', 'workflowId', { unique: false });
      database.indexManager.ensureIndex('services', 'name', { unique: false });
      database.indexManager.ensureIndex('services', 'status', { unique: false });
      database.indexManager.ensureIndex('alerts', 'severity', { unique: false });
      database.indexManager.ensureIndex('alerts', 'status', { unique: false });
      database.indexManager.ensureIndex('logs', 'serviceId', { unique: false });
      database.indexManager.ensureIndex('logs', 'level', { unique: false });
    }
  },
  async down(database) {
    if (database.indexManager) {
      database.indexManager.dropIndex('users', 'email');
      database.indexManager.dropIndex('tasks', 'status');
      database.indexManager.dropIndex('services', 'status');
    }
  }
};
