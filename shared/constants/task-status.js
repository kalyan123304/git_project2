/**
 * NEXUSDIST Distributed Task Status and Priority Constants
 */

const TaskStatus = Object.freeze({
  PENDING: 'PENDING',
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  RETRYING: 'RETRYING',
  CANCELLED: 'CANCELLED',
  TIMED_OUT: 'TIMED_OUT',
  DEAD_LETTERED: 'DEAD_LETTERED'
});

const TaskPriority = Object.freeze({
  LOW: 'LOW',
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL'
});

const PriorityWeights = Object.freeze({
  [TaskPriority.LOW]: 1,
  [TaskPriority.NORMAL]: 5,
  [TaskPriority.HIGH]: 10,
  [TaskPriority.CRITICAL]: 25
});

const TaskType = Object.freeze({
  DATA_PROCESSING: 'DATA_PROCESSING',
  REPORT_GENERATION: 'REPORT_GENERATION',
  DATABASE_BACKUP: 'DATABASE_BACKUP',
  NOTIFICATION_BROADCAST: 'NOTIFICATION_BROADCAST',
  METRIC_AGGREGATION: 'METRIC_AGGREGATION',
  AI_INFERENCE: 'AI_INFERENCE',
  HEALTH_AUDIT: 'HEALTH_AUDIT',
  LOG_ARCHIVAL: 'LOG_ARCHIVAL',
  CACHE_WARMING: 'CACHE_WARMING',
  CHAOS_SIMULATION: 'CHAOS_SIMULATION'
});

function isTerminalStatus(status) {
  return [
    TaskStatus.COMPLETED,
    TaskStatus.FAILED,
    TaskStatus.CANCELLED,
    TaskStatus.TIMED_OUT,
    TaskStatus.DEAD_LETTERED
  ].includes(status);
}

function canRetry(status, attempts, maxRetries) {
  if (attempts >= maxRetries) return false;
  return status === TaskStatus.FAILED || status === TaskStatus.TIMED_OUT;
}

module.exports = {
  TaskStatus,
  TaskPriority,
  PriorityWeights,
  TaskType,
  isTerminalStatus,
  canRetry
};
