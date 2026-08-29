/**
 * NEXUSDIST - Trace & Span Schema Definition
 */

'use strict';

const TraceSchema = {
  tableName: 'traces',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_traces_trace_id', field: 'traceId', unique: false },
    { name: 'idx_traces_parent_span_id', field: 'parentSpanId', unique: false },
    { name: 'idx_traces_service_name', field: 'serviceName', unique: false },
    { name: 'idx_traces_start_time', field: 'startTime', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    traceId: { type: 'string', required: true },
    spanId: { type: 'string', required: true },
    parentSpanId: { type: 'string', default: null },
    name: { type: 'string', required: true },
    serviceName: { type: 'string', required: true },
    kind: { type: 'string', enum: ['SERVER', 'CLIENT', 'PRODUCER', 'CONSUMER', 'INTERNAL'], default: 'SERVER' },
    startTime: { type: 'number', required: true },
    endTime: { type: 'number', default: null },
    durationMs: { type: 'number', default: null },
    statusCode: { type: 'string', enum: ['UNSET', 'OK', 'ERROR'], default: 'OK' },
    statusMessage: { type: 'string', default: '' },
    tags: { type: 'object', default: {} },
    logs: { type: 'array', default: [] }
  },

  validate(data) {
    const errors = [];
    if (!data.traceId) errors.push('traceId is required');
    if (!data.spanId) errors.push('spanId is required');
    if (!data.serviceName) errors.push('serviceName is required');
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = TraceSchema;
