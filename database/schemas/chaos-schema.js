/**
 * NEXUSDIST - Chaos Engineering Experiments Schema Definition
 */

'use strict';

const chaosSchema = {
  tableName: 'chaos_experiments',
  primaryKey: 'experimentId',
  fields: {
    experimentId: { type: 'string', required: true, unique: true },
    scenarioName: { type: 'string', required: true },
    faultType: { type: 'string', required: true },
    targetService: { type: 'string', required: true },
    status: { type: 'string', enum: ['PENDING', 'RUNNING', 'COMPLETED', 'ABORTED'], default: 'PENDING' },
    params: { type: 'object', default: {} },
    observedSystemReaction: { type: 'object', default: {} },
    startedAt: { type: 'string', required: true },
    completedAt: { type: 'string', required: false }
  },
  indexes: [
    { name: 'idx_chaos_service', field: 'targetService', type: 'BTREE' },
    { name: 'idx_chaos_status', field: 'status', type: 'BTREE' }
  ]
};

module.exports = chaosSchema;
