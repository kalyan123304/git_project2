/**
 * NEXUSDIST - Database Schemas Index
 */

'use strict';

const userSchema = require('./user-schema');
const taskSchema = require('./task-schema');
const serviceSchema = require('./service-schema');
const eventSchema = require('./event-schema');
const logSchema = require('./log-schema');
const metricSchema = require('./metric-schema');
const alertSchema = require('./alert-schema');
const traceSchema = require('./trace-schema');
const workflowSchema = require('./workflow-schema');
const incidentSchema = require('./incident-schema');
const chaosSchema = require('./chaos-schema');

module.exports = {
  users: userSchema,
  tasks: taskSchema,
  services: serviceSchema,
  events: eventSchema,
  logs: logSchema,
  metrics: metricSchema,
  alerts: alertSchema,
  traces: traceSchema,
  workflows: workflowSchema,
  incidents: incidentSchema,
  chaos_experiments: chaosSchema
};
