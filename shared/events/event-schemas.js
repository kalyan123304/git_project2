/**
 * NEXUSDIST Event Schemas and Contract Validators
 */

const { SystemEvents } = require('../constants/events');

const EventSchemas = Object.freeze({
  [SystemEvents.USER_CREATED]: {
    userId: { type: 'string', required: true },
    username: { type: 'string', required: true },
    email: { type: 'string', required: true, email: true },
    role: { type: 'string', required: true }
  },

  [SystemEvents.USER_LOGGED_IN]: {
    userId: { type: 'string', required: true },
    username: { type: 'string', required: true },
    ipAddress: { type: 'string', required: true },
    userAgent: { type: 'string' }
  },

  [SystemEvents.TASK_CREATED]: {
    taskId: { type: 'string', required: true },
    type: { type: 'string', required: true },
    priority: { type: 'string', required: true },
    userId: { type: 'string' }
  },

  [SystemEvents.TASK_COMPLETED]: {
    taskId: { type: 'string', required: true },
    durationMs: { type: 'number', required: true },
    workerId: { type: 'string', required: true }
  },

  [SystemEvents.TASK_FAILED]: {
    taskId: { type: 'string', required: true },
    error: { type: 'string', required: true },
    attempts: { type: 'number', required: true }
  },

  [SystemEvents.SERVICE_HEALTHY]: {
    serviceName: { type: 'string', required: true },
    instanceId: { type: 'string', required: true }
  },

  [SystemEvents.SERVICE_CRITICAL]: {
    serviceName: { type: 'string', required: true },
    instanceId: { type: 'string', required: true },
    reason: { type: 'string', required: true }
  },

  [SystemEvents.CIRCUIT_OPENED]: {
    serviceName: { type: 'string', required: true },
    reason: { type: 'string', required: true }
  },

  [SystemEvents.ALERT_TRIGGERED]: {
    alertId: { type: 'string', required: true },
    ruleName: { type: 'string', required: true },
    severity: { type: 'string', required: true },
    message: { type: 'string', required: true }
  }
});

module.exports = {
  EventSchemas
};
