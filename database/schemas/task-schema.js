/**
 * NEXUSDIST - Task Schema Definition & Validation
 */

'use strict';

const TaskSchema = {
  tableName: 'tasks',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_tasks_status', field: 'status', unique: false },
    { name: 'idx_tasks_priority', field: 'priority', unique: false },
    { name: 'idx_tasks_assigned_worker', field: 'assignedWorkerId', unique: false },
    { name: 'idx_tasks_workflow_id', field: 'workflowId', unique: false },
    { name: 'idx_tasks_created_at', field: 'createdAt', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    title: { type: 'string', required: true },
    type: { type: 'string', required: true, default: 'COMPUTE' },
    status: {
      type: 'string',
      required: true,
      enum: ['PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'CANCELLED'],
      default: 'PENDING'
    },
    priority: { type: 'number', default: 1, min: 1, max: 10 }, // 10 is highest priority
    payload: { type: 'object', default: {} },
    result: { type: 'object', default: null },
    error: { type: 'object', default: null },
    progress: { type: 'number', default: 0, min: 0, max: 100 },
    workflowId: { type: 'string', default: null },
    parentTaskId: { type: 'string', default: null },
    dependencies: { type: 'array', default: [] },
    assignedWorkerId: { type: 'string', default: null },
    retryCount: { type: 'number', default: 0 },
    maxRetries: { type: 'number', default: 3 },
    backoffMs: { type: 'number', default: 1000 },
    timeoutMs: { type: 'number', default: 30000 },
    startedAt: { type: 'number', default: null },
    completedAt: { type: 'number', default: null },
    durationMs: { type: 'number', default: null },
    createdBy: { type: 'string', default: 'system' },
    createdAt: { type: 'number', default: () => Date.now() },
    updatedAt: { type: 'number', default: () => Date.now() }
  },

  validate(data) {
    const errors = [];
    if (!data.title || typeof data.title !== 'string') {
      errors.push('Task title is required');
    }
    if (data.status && !['PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'CANCELLED'].includes(data.status)) {
      errors.push(`Invalid task status: ${data.status}`);
    }
    if (data.priority !== undefined && (data.priority < 1 || data.priority > 10)) {
      errors.push('Task priority must be an integer between 1 and 10');
    }
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = TaskSchema;
