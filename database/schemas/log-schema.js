/**
 * NEXUSDIST - Log Record Schema Definition
 */

'use strict';

const LogSchema = {
  tableName: 'logs',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_logs_service_id', field: 'serviceId', unique: false },
    { name: 'idx_logs_level', field: 'level', unique: false },
    { name: 'idx_logs_trace_id', field: 'traceId', unique: false },
    { name: 'idx_logs_timestamp', field: 'timestamp', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    serviceId: { type: 'string', required: true },
    level: { type: 'string', required: true, enum: ['DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL'], default: 'INFO' },
    message: { type: 'string', required: true },
    traceId: { type: 'string', default: null },
    spanId: { type: 'string', default: null },
    requestId: { type: 'string', default: null },
    context: { type: 'object', default: {} },
    error: { type: 'object', default: null },
    timestamp: { type: 'number', default: () => Date.now() }
  },

  validate(data) {
    const errors = [];
    if (!data.serviceId) errors.push('serviceId is required');
    if (!data.message) errors.push('Log message is required');
    if (!['DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL'].includes(data.level)) errors.push('Invalid log level');
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = LogSchema;
