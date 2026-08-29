/**
 * NEXUSDIST Service Health Status and Registry Constants
 */

const ServiceStatus = Object.freeze({
  HEALTHY: 'HEALTHY',
  WARNING: 'WARNING',
  CRITICAL: 'CRITICAL',
  OFFLINE: 'OFFLINE',
  STARTING: 'STARTING',
  DEGRADED: 'DEGRADED',
  MAINTENANCE: 'MAINTENANCE'
});

const ServiceNames = Object.freeze({
  API_GATEWAY: 'api-gateway',
  AUTH_SERVICE: 'auth-service',
  USER_SERVICE: 'user-service',
  TASK_SERVICE: 'task-service',
  NOTIFICATION_SERVICE: 'notification-service',
  ANALYTICS_SERVICE: 'analytics-service',
  MONITORING_SERVICE: 'monitoring-service'
});

const CircuitBreakerState = Object.freeze({
  CLOSED: 'CLOSED',       // Normal operation, all requests passed through
  OPEN: 'OPEN',           // Tripped, requests fail fast with fallback
  HALF_OPEN: 'HALF_OPEN'  // Trial mode, letting limited probe requests through
});

const LoadBalancerAlgorithm = Object.freeze({
  ROUND_ROBIN: 'ROUND_ROBIN',
  LEAST_CONNECTIONS: 'LEAST_CONNECTIONS',
  WEIGHTED_RESPONSE_TIME: 'WEIGHTED_RESPONSE_TIME',
  IP_HASH: 'IP_HASH',
  RANDOM: 'RANDOM'
});

module.exports = {
  ServiceStatus,
  ServiceNames,
  CircuitBreakerState,
  LoadBalancerAlgorithm
};
