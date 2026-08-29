/**
 * NEXUSDIST - Incident Management Schema Definition
 */

'use strict';

const incidentSchema = {
  tableName: 'incidents',
  primaryKey: 'id',
  fields: {
    id: { type: 'string', required: true, unique: true },
    title: { type: 'string', required: true },
    severity: { type: 'string', enum: ['P1', 'P2', 'P3', 'P4'], default: 'P2' },
    status: { type: 'string', enum: ['OPEN', 'TRIAGED', 'MITIGATING', 'RESOLVED', 'CLOSED'], default: 'OPEN' },
    commanderId: { type: 'string', required: true },
    affectedServices: { type: 'array', default: [] },
    timeline: { type: 'array', default: [] },
    rootCause: { type: 'string', required: false },
    preventativeActions: { type: 'array', default: [] },
    createdAt: { type: 'string', required: true },
    resolvedAt: { type: 'string', required: false },
    durationMinutes: { type: 'number', required: false }
  },
  indexes: [
    { name: 'idx_incidents_status', field: 'status', type: 'BTREE' },
    { name: 'idx_incidents_severity', field: 'severity', type: 'BTREE' },
    { name: 'idx_incidents_created', field: 'createdAt', type: 'BTREE' }
  ]
};

module.exports = incidentSchema;
