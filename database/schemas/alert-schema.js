/**
 * NEXUSDIST - Alert Schema Definition & Validation
 */

'use strict';

const AlertSchema = {
  tableName: 'alerts',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_alerts_severity', field: 'severity', unique: false },
    { name: 'idx_alerts_status', field: 'status', unique: false },
    { name: 'idx_alerts_service_id', field: 'serviceId', unique: false },
    { name: 'idx_alerts_created_at', field: 'createdAt', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    title: { type: 'string', required: true },
    description: { type: 'string', default: '' },
    severity: { type: 'string', required: true, enum: ['INFO', 'WARNING', 'CRITICAL'], default: 'WARNING' },
    status: { type: 'string', required: true, enum: ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'SILENCED'], default: 'ACTIVE' },
    serviceId: { type: 'string', default: null },
    metricName: { type: 'string', default: null },
    threshold: { type: 'number', default: null },
    currentValue: { type: 'number', default: null },
    ruleId: { type: 'string', default: null },
    acknowledgedBy: { type: 'string', default: null },
    acknowledgedAt: { type: 'number', default: null },
    resolvedBy: { type: 'string', default: null },
    resolvedAt: { type: 'number', default: null },
    notificationChannels: { type: 'array', default: ['slack', 'email'] },
    metadata: { type: 'object', default: {} },
    createdAt: { type: 'number', default: () => Date.now() },
    updatedAt: { type: 'number', default: () => Date.now() }
  },

  validate(data) {
    const errors = [];
    if (!data.title || typeof data.title !== 'string') errors.push('Alert title is required');
    if (!['INFO', 'WARNING', 'CRITICAL'].includes(data.severity)) errors.push('Invalid alert severity');
    if (!['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'SILENCED'].includes(data.status)) errors.push('Invalid alert status');
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = AlertSchema;
