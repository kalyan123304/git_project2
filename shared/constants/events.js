/**
 * NEXUSDIST Distributed Event Constants
 */

const SystemEvents = Object.freeze({
  // User Lifecycle Events
  USER_CREATED: 'user.created',
  USER_UPDATED: 'user.updated',
  USER_DELETED: 'user.deleted',
  USER_LOGGED_IN: 'user.logged_in',
  USER_LOGGED_OUT: 'user.logged_out',
  USER_ROLE_CHANGED: 'user.role_changed',
  USER_SUSPENDED: 'user.suspended',
  USER_ACTIVATED: 'user.activated',

  // Task Lifecycle Events
  TASK_CREATED: 'task.created',
  TASK_QUEUED: 'task.queued',
  TASK_STARTED: 'task.started',
  TASK_PROGRESS: 'task.progress',
  TASK_COMPLETED: 'task.completed',
  TASK_FAILED: 'task.failed',
  TASK_RETRIED: 'task.retried',
  TASK_CANCELLED: 'task.cancelled',
  TASK_TIMEOUT: 'task.timeout',
  TASK_DEAD_LETTERED: 'task.dead_lettered',

  // Worker Events
  WORKER_REGISTERED: 'worker.registered',
  WORKER_HEARTBEAT: 'worker.heartbeat',
  WORKER_BUSY: 'worker.busy',
  WORKER_IDLE: 'worker.idle',
  WORKER_STOPPED: 'worker.stopped',

  // Service Lifecycle Events
  SERVICE_REGISTERED: 'service.registered',
  SERVICE_HEARTBEAT: 'service.heartbeat',
  SERVICE_HEALTHY: 'service.healthy',
  SERVICE_WARNING: 'service.warning',
  SERVICE_CRITICAL: 'service.critical',
  SERVICE_OFFLINE: 'service.offline',
  SERVICE_RECOVERED: 'service.recovered',
  SERVICE_SCALED: 'service.scaled',
  SERVICE_RESTARTED: 'service.restarted',

  // Circuit Breaker Events
  CIRCUIT_OPENED: 'circuit.opened',
  CIRCUIT_HALF_OPENED: 'circuit.half_opened',
  CIRCUIT_CLOSED: 'circuit.closed',
  CIRCUIT_FALLBACK: 'circuit.fallback',

  // Load Balancer Events
  LOAD_BALANCER_ROUTE: 'load_balancer.route',
  LOAD_BALANCER_FAILOVER: 'load_balancer.failover',

  // Notification Events
  NOTIFICATION_REQUESTED: 'notification.requested',
  NOTIFICATION_SENT: 'notification.sent',
  NOTIFICATION_FAILED: 'notification.failed',
  NOTIFICATION_DELIVERED: 'notification.delivered',

  // Alert Events
  ALERT_TRIGGERED: 'alert.triggered',
  ALERT_ACKNOWLEDGED: 'alert.acknowledged',
  ALERT_RESOLVED: 'alert.resolved',
  ALERT_SUPPRESSED: 'alert.suppressed',

  // Database Events
  DB_QUERY_EXECUTED: 'db.query_executed',
  DB_TRANSACTION_BEGUN: 'db.transaction_begun',
  DB_TRANSACTION_COMMITTED: 'db.transaction_committed',
  DB_TRANSACTION_ROLLBACK: 'db.transaction_rollback',
  DB_CONNECTION_ACQUIRED: 'db.connection_acquired',
  DB_CONNECTION_RELEASED: 'db.connection_released',

  // Message Queue Events
  MESSAGE_PUBLISHED: 'queue.message_published',
  MESSAGE_CONSUMED: 'queue.message_consumed',
  MESSAGE_ACKNOWLEDGED: 'queue.message_ack',
  MESSAGE_REJECTED: 'queue.message_nack',
  MESSAGE_EXPIRED: 'queue.message_expired',

  // Distributed Tracing & Telemetry
  TRACE_SPAN_START: 'trace.span_start',
  TRACE_SPAN_END: 'trace.span_end',
  METRIC_INGESTED: 'metric.ingested',
  LOG_EMITTED: 'log.emitted',

  // Chaos & Failure Simulation Events
  CHAOS_FAILURE_INJECTED: 'chaos.failure_injected',
  CHAOS_LATENCY_INJECTED: 'chaos.latency_injected',
  CHAOS_RECOVERED: 'chaos.recovered'
});

const EventCategories = Object.freeze({
  SECURITY: 'SECURITY',
  TASK: 'TASK',
  SERVICE: 'SERVICE',
  NETWORK: 'NETWORK',
  QUEUE: 'QUEUE',
  DATABASE: 'DATABASE',
  MONITORING: 'MONITORING',
  ALERT: 'ALERT',
  CHAOS: 'CHAOS'
});

function getEventCategory(eventName) {
  if (eventName.startsWith('user.')) return EventCategories.SECURITY;
  if (eventName.startsWith('task.') || eventName.startsWith('worker.')) return EventCategories.TASK;
  if (eventName.startsWith('service.') || eventName.startsWith('circuit.')) return EventCategories.SERVICE;
  if (eventName.startsWith('load_balancer.') || eventName.startsWith('trace.')) return EventCategories.NETWORK;
  if (eventName.startsWith('queue.')) return EventCategories.QUEUE;
  if (eventName.startsWith('db.')) return EventCategories.DATABASE;
  if (eventName.startsWith('alert.')) return EventCategories.ALERT;
  if (eventName.startsWith('chaos.')) return EventCategories.CHAOS;
  return EventCategories.MONITORING;
}

module.exports = {
  SystemEvents,
  EventCategories,
  getEventCategory
};
