/**
 * NEXUSDIST - Workflow & DAG Schema Definition
 */

'use strict';

const workflowSchema = {
  tableName: 'workflows',
  primaryKey: 'id',
  fields: {
    id: { type: 'string', required: true, unique: true },
    templateId: { type: 'string', required: false },
    name: { type: 'string', required: true },
    status: { type: 'string', enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'ABORTED'], default: 'PENDING' },
    nodes: { type: 'array', default: [] },
    initialPayload: { type: 'object', default: {} },
    results: { type: 'object', default: {} },
    error: { type: 'string', required: false },
    startedAt: { type: 'string', required: true },
    completedAt: { type: 'string', required: false },
    durationMs: { type: 'number', required: false }
  },
  indexes: [
    { name: 'idx_workflows_status', field: 'status', type: 'BTREE' },
    { name: 'idx_workflows_started', field: 'startedAt', type: 'BTREE' }
  ]
};

module.exports = workflowSchema;
