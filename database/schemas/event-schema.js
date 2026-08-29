/**
 * NEXUSDIST - Event Schema Definition & Validation
 */

'use strict';

const EventSchema = {
  tableName: 'events',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_events_name', field: 'name', unique: false },
    { name: 'idx_events_source_service', field: 'sourceService', unique: false },
    { name: 'idx_events_trace_id', field: 'traceId', unique: false },
    { name: 'idx_events_timestamp', field: 'timestamp', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    name: { type: 'string', required: true },
    sourceService: { type: 'string', required: true },
    targetService: { type: 'string', default: '*' },
    traceId: { type: 'string', default: null },
    spanId: { type: 'string', default: null },
    correlationId: { type: 'string', default: null },
    causationId: { type: 'string', default: null },
    payload: { type: 'object', default: {} },
    metadata: { type: 'object', default: {} },
    status: { type: 'string', enum: ['PUBLISHED', 'ACKNOWLEDGED', 'FAILED', 'DEAD_LETTER'], default: 'PUBLISHED' },
    deliveryAttempts: { type: 'number', default: 0 },
    timestamp: { type: 'number', default: () => Date.now() }
  },

  validate(data) {
    const errors = [];
    if (!data.name || typeof data.name !== 'string') {
      errors.push('Event name is required');
    }
    if (!data.sourceService || typeof data.sourceService !== 'string') {
      errors.push('Source service is required');
    }
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = EventSchema;
