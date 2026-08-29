/**
 * NEXUSDIST Global Configuration Defaults and Thresholds
 */

const ConfigDefaults = Object.freeze({
  APP_NAME: 'NEXUSDIST',
  VERSION: '1.0.0',
  ENV: process.env.NODE_ENV || 'development',

  // JWT Configuration
  JWT_SECRET: process.env.JWT_SECRET || 'nexusdist-enterprise-super-secret-key-2026',
  JWT_ACCESS_EXPIRY: process.env.JWT_ACCESS_EXPIRY || '1h',
  JWT_REFRESH_EXPIRY: process.env.JWT_REFRESH_EXPIRY || '7d',
  JWT_ISSUER: 'nexusdist-auth-authority',

  // Rate Limiting Defaults
  RATE_LIMIT_WINDOW_MS: 60 * 1000, // 1 minute
  RATE_LIMIT_MAX_REQUESTS: 200,    // 200 requests per minute
  RATE_LIMIT_BURST: 50,

  // Circuit Breaker Defaults
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: 5,   // 5 consecutive or >50% failures
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: 10000, // 10s cooldown
  CIRCUIT_BREAKER_HALF_OPEN_PROBES: 3,    // 3 successful requests to close
  CIRCUIT_BREAKER_WINDOW_MS: 15000,       // 15s sliding error window

  // Load Balancer Defaults
  DEFAULT_LOAD_BALANCER: 'ROUND_ROBIN',
  HEALTH_CHECK_INTERVAL_MS: 5000,         // Check instances every 5s
  HEALTH_CHECK_TIMEOUT_MS: 2000,          // 2s timeout per probe

  // Worker & Task Engine Defaults
  WORKER_POOL_INITIAL_SIZE: 4,
  WORKER_POOL_MAX_SIZE: 16,
  WORKER_POLL_INTERVAL_MS: 500,
  TASK_MAX_RETRIES: 3,
  TASK_RETRY_BACKOFF_FACTOR: 2,
  TASK_BASE_RETRY_DELAY_MS: 1000,
  TASK_DEFAULT_TIMEOUT_MS: 30000,         // 30s max task time

  // Message Queue Defaults
  QUEUE_MAX_CAPACITY: 10000,
  MESSAGE_DEFAULT_TTL_MS: 86400000,       // 24 hours
  DLQ_MAX_RETRIES: 5,

  // Distributed Tracing Defaults
  TRACING_SAMPLING_RATE: 1.0,             // 100% trace sampling
  MAX_SPANS_BUFFER: 5000,

  // Analytics & Aggregations
  METRIC_RETENTION_POINTS: 1000,
  HISTOGRAM_BUCKETS: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000],

  // Alerting Thresholds
  ALERT_THRESHOLDS: {
    CPU_HIGH_PERCENT: 85,
    CPU_CRITICAL_PERCENT: 95,
    MEMORY_HIGH_PERCENT: 85,
    MEMORY_CRITICAL_PERCENT: 95,
    LATENCY_WARN_MS: 400,
    LATENCY_CRITICAL_MS: 1000,
    ERROR_RATE_WARN_PERCENT: 5,
    ERROR_RATE_CRITICAL_PERCENT: 15,
    QUEUE_DEPTH_WARN: 50,
    QUEUE_DEPTH_CRITICAL: 200
  }
});

module.exports = {
  ConfigDefaults
};
