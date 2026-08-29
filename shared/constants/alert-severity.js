/**
 * NEXUSDIST Alert Severity and Incident Constants
 */

const AlertSeverity = Object.freeze({
  INFO: 'INFO',
  WARNING: 'WARNING',
  CRITICAL: 'CRITICAL',
  FATAL: 'FATAL'
});

const AlertStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  ACKNOWLEDGED: 'ACKNOWLEDGED',
  RESOLVED: 'RESOLVED',
  SUPPRESSED: 'SUPPRESSED'
});

const AlertMetricType = Object.freeze({
  CPU_USAGE: 'CPU_USAGE',
  MEMORY_USAGE: 'MEMORY_USAGE',
  ERROR_RATE: 'ERROR_RATE',
  RESPONSE_TIME: 'RESPONSE_TIME',
  QUEUE_DEPTH: 'QUEUE_DEPTH',
  CIRCUIT_OPEN: 'CIRCUIT_OPEN',
  SERVICE_OFFLINE: 'SERVICE_OFFLINE',
  DB_CONNECTION_LEAK: 'DB_CONNECTION_LEAK',
  AUTH_FAILURE_SPIKE: 'AUTH_FAILURE_SPIKE'
});

const LogLevels = Object.freeze({
  DEBUG: 'DEBUG',
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  CRITICAL: 'CRITICAL'
});

const LogLevelWeights = Object.freeze({
  [LogLevels.DEBUG]: 10,
  [LogLevels.INFO]: 20,
  [LogLevels.WARN]: 30,
  [LogLevels.ERROR]: 40,
  [LogLevels.CRITICAL]: 50
});

module.exports = {
  AlertSeverity,
  AlertStatus,
  AlertMetricType,
  LogLevels,
  LogLevelWeights
};
