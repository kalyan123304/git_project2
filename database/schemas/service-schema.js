/**
 * NEXUSDIST - Service Instance Schema Definition & Validation
 */

'use strict';

const ServiceSchema = {
  tableName: 'services',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_services_name', field: 'name', unique: false },
    { name: 'idx_services_status', field: 'status', unique: false },
    { name: 'idx_services_zone', field: 'zone', unique: false },
    { name: 'idx_services_last_heartbeat', field: 'lastHeartbeat', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    name: { type: 'string', required: true },
    version: { type: 'string', default: '1.0.0' },
    host: { type: 'string', default: '127.0.0.1' },
    port: { type: 'number', required: true },
    zone: { type: 'string', default: 'us-east-1a' },
    status: {
      type: 'string',
      required: true,
      enum: ['HEALTHY', 'WARNING', 'CRITICAL', 'OFFLINE', 'DRAINING', 'INITIALIZING'],
      default: 'INITIALIZING'
    },
    weight: { type: 'number', default: 100 },
    activeConnections: { type: 'number', default: 0 },
    requestCount: { type: 'number', default: 0 },
    errorCount: { type: 'number', default: 0 },
    cpuUsage: { type: 'number', default: 0.0 }, // Percentage
    memoryUsage: { type: 'number', default: 0.0 }, // MB
    responseTimeP50: { type: 'number', default: 5.0 }, // ms
    responseTimeP95: { type: 'number', default: 15.0 }, // ms
    responseTimeP99: { type: 'number', default: 45.0 }, // ms
    tags: { type: 'array', default: [] },
    healthCheckUrl: { type: 'string', default: '/health' },
    lastHeartbeat: { type: 'number', default: () => Date.now() },
    uptimeSeconds: { type: 'number', default: 0 },
    createdAt: { type: 'number', default: () => Date.now() },
    updatedAt: { type: 'number', default: () => Date.now() }
  },

  validate(data) {
    const errors = [];
    if (!data.name || typeof data.name !== 'string') {
      errors.push('Service name is required');
    }
    if (!data.port || typeof data.port !== 'number') {
      errors.push('Service port is required and must be a number');
    }
    if (data.status && !['HEALTHY', 'WARNING', 'CRITICAL', 'OFFLINE', 'DRAINING', 'INITIALIZING'].includes(data.status)) {
      errors.push(`Invalid service status: ${data.status}`);
    }
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = ServiceSchema;
