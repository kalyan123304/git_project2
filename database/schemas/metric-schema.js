/**
 * NEXUSDIST - Metric Schema Definition & Validation
 */

'use strict';

const MetricSchema = {
  tableName: 'metrics',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_metrics_service_id', field: 'serviceId', unique: false },
    { name: 'idx_metrics_name', field: 'name', unique: false },
    { name: 'idx_metrics_timestamp', field: 'timestamp', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    serviceId: { type: 'string', required: true },
    name: { type: 'string', required: true },
    type: { type: 'string', enum: ['counter', 'gauge', 'histogram', 'summary'], default: 'gauge' },
    value: { type: 'number', required: true },
    unit: { type: 'string', default: '' },
    tags: { type: 'object', default: {} },
    timestamp: { type: 'number', default: () => Date.now() }
  },

  validate(data) {
    const errors = [];
    if (!data.serviceId) errors.push('serviceId is required');
    if (!data.name) errors.push('metric name is required');
    if (data.value === undefined || typeof data.value !== 'number') errors.push('value must be a number');
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = MetricSchema;
