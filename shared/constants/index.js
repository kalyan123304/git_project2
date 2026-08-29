/**
 * NEXUSDIST Constants Aggregator
 */

const HttpStatusModule = require('./http-status');
const EventsModule = require('./events');
const ErrorsModule = require('./errors');
const RolesModule = require('./roles');
const TaskStatusModule = require('./task-status');
const ServiceStatusModule = require('./service-status');
const AlertSeverityModule = require('./alert-severity');

module.exports = {
  ...HttpStatusModule,
  ...EventsModule,
  ...ErrorsModule,
  ...RolesModule,
  ...TaskStatusModule,
  ...ServiceStatusModule,
  ...AlertSeverityModule
};
