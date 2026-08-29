/**
 * Migration 003: Setup Distributed Partitioning Metadata & WAL Checkpoint Table
 */

'use strict';

module.exports = {
  id: '003_add_distributed_partitions',
  name: 'Initialize partition metadata and WAL checkpointers',
  async up(database) {
    if (!database.hasTable('_cluster_partitions')) {
      database.createTable('_cluster_partitions', {
        primaryKey: 'id',
        fields: {
          id: { type: 'string', required: true },
          table: { type: 'string', required: true },
          partitionKey: { type: 'string', required: true },
          assignedShard: { type: 'number', required: true },
          rangeStart: { type: 'string', default: null },
          rangeEnd: { type: 'string', default: null },
          replicaNodes: { type: 'array', default: [] },
          createdAt: { type: 'number', default: () => Date.now() }
        }
      });
    }
  },
  async down(database) {
    if (database.hasTable('_cluster_partitions')) {
      database.dropTable('_cluster_partitions');
    }
  }
};
