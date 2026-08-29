/**
 * NEXUSDIST Service Port Allocations and Base URLs
 */

const PORTS = Object.freeze({
  API_GATEWAY: parseInt(process.env.API_GATEWAY_PORT || '4000', 10),
  AUTH_SERVICE: parseInt(process.env.AUTH_SERVICE_PORT || '4001', 10),
  USER_SERVICE: parseInt(process.env.USER_SERVICE_PORT || '4002', 10),
  TASK_SERVICE: parseInt(process.env.TASK_SERVICE_PORT || '4003', 10),
  NOTIFICATION_SERVICE: parseInt(process.env.NOTIFICATION_SERVICE_PORT || '4004', 10),
  ANALYTICS_SERVICE: parseInt(process.env.ANALYTICS_SERVICE_PORT || '4005', 10),
  MONITORING_SERVICE: parseInt(process.env.MONITORING_SERVICE_PORT || '4006', 10)
});

const SERVICE_URLS = Object.freeze({
  'api-gateway': `http://localhost:${PORTS.API_GATEWAY}`,
  'auth-service': `http://localhost:${PORTS.AUTH_SERVICE}`,
  'user-service': `http://localhost:${PORTS.USER_SERVICE}`,
  'task-service': `http://localhost:${PORTS.TASK_SERVICE}`,
  'notification-service': `http://localhost:${PORTS.NOTIFICATION_SERVICE}`,
  'analytics-service': `http://localhost:${PORTS.ANALYTICS_SERVICE}`,
  'monitoring-service': `http://localhost:${PORTS.MONITORING_SERVICE}`
});

module.exports = {
  PORTS,
  SERVICE_URLS
};
