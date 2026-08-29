/**
 * NEXUSDIST Standard Error Codes and Custom Error Classes
 */

const { HttpStatus } = require('./http-status');

const ErrorCodes = Object.freeze({
  // Authentication & Authorization (1000 - 1099)
  INVALID_CREDENTIALS: 'ERR_AUTH_INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'ERR_AUTH_TOKEN_EXPIRED',
  TOKEN_INVALID: 'ERR_AUTH_TOKEN_INVALID',
  TOKEN_MISSING: 'ERR_AUTH_TOKEN_MISSING',
  INSUFFICIENT_PERMISSIONS: 'ERR_AUTH_FORBIDDEN',
  ACCOUNT_LOCKED: 'ERR_AUTH_ACCOUNT_LOCKED',
  SESSION_EXPIRED: 'ERR_AUTH_SESSION_EXPIRED',
  MFA_REQUIRED: 'ERR_AUTH_MFA_REQUIRED',

  // Validation & Client Errors (2000 - 2099)
  VALIDATION_ERROR: 'ERR_VAL_INVALID_INPUT',
  MISSING_REQUIRED_FIELD: 'ERR_VAL_MISSING_FIELD',
  INVALID_FORMAT: 'ERR_VAL_INVALID_FORMAT',
  RESOURCE_NOT_FOUND: 'ERR_RES_NOT_FOUND',
  RESOURCE_ALREADY_EXISTS: 'ERR_RES_ALREADY_EXISTS',
  RATE_LIMIT_EXCEEDED: 'ERR_REQ_RATE_LIMIT_EXCEEDED',
  REQUEST_PAYLOAD_TOO_LARGE: 'ERR_REQ_PAYLOAD_TOO_LARGE',

  // Service & Distributed System Errors (3000 - 3099)
  SERVICE_UNAVAILABLE: 'ERR_SVC_UNAVAILABLE',
  SERVICE_TIMEOUT: 'ERR_SVC_TIMEOUT',
  CIRCUIT_BREAKER_OPEN: 'ERR_CIRCUIT_BREAKER_OPEN',
  ROUTING_FAILED: 'ERR_ROUTING_FAILED',
  SERVICE_DISCOVERY_FAILED: 'ERR_DISCOVERY_FAILED',
  LEADER_ELECTION_FAILED: 'ERR_RAFT_LEADER_FAILED',
  SAGA_STEP_FAILED: 'ERR_SAGA_STEP_FAILED',
  SAGA_COMPENSATION_FAILED: 'ERR_SAGA_COMPENSATION_FAILED',

  // Task & Queue Errors (4000 - 4099)
  TASK_EXECUTION_FAILED: 'ERR_TASK_FAILED',
  TASK_NOT_FOUND: 'ERR_TASK_NOT_FOUND',
  TASK_ALREADY_RUNNING: 'ERR_TASK_ALREADY_RUNNING',
  WORKER_UNAVAILABLE: 'ERR_WORKER_UNAVAILABLE',
  QUEUE_FULL: 'ERR_QUEUE_OVERFLOW',
  QUEUE_EMPTY: 'ERR_QUEUE_EMPTY',
  MESSAGE_RETRY_EXHAUSTED: 'ERR_MSG_RETRY_EXHAUSTED',

  // Database Errors (5000 - 5099)
  DATABASE_CONNECTION_FAILED: 'ERR_DB_CONN_FAILED',
  DATABASE_QUERY_ERROR: 'ERR_DB_QUERY_FAILED',
  TRANSACTION_DEADLOCK: 'ERR_DB_DEADLOCK',
  OPTIMISTIC_LOCK_FAILED: 'ERR_DB_CONCURRENCY_CONFLICT',
  RECORD_NOT_FOUND: 'ERR_DB_NOT_FOUND',

  // System & Internal (9000 - 9999)
  INTERNAL_ERROR: 'ERR_SYS_INTERNAL',
  NOT_IMPLEMENTED: 'ERR_SYS_NOT_IMPLEMENTED',
  CHAOS_SIMULATION_TRIGGERED: 'ERR_CHAOS_INJECTED'
});

class AppError extends Error {
  constructor(message, code = ErrorCodes.INTERNAL_ERROR, statusCode = HttpStatus.INTERNAL_SERVER_ERROR, details = null) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.timestamp = new Date().toISOString();
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      success: false,
      error: {
        name: this.name,
        code: this.code,
        message: this.message,
        statusCode: this.statusCode,
        details: this.details,
        timestamp: this.timestamp
      }
    };
  }
}

class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, ErrorCodes.VALIDATION_ERROR, HttpStatus.BAD_REQUEST, details);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', code = ErrorCodes.TOKEN_MISSING) {
    super(message, code, HttpStatus.UNAUTHORIZED);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Access forbidden: Insufficient permissions', code = ErrorCodes.INSUFFICIENT_PERMISSIONS) {
    super(message, code, HttpStatus.FORBIDDEN);
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource', id = null) {
    const msg = id ? `${resource} with identifier '${id}' not found` : `${resource} not found`;
    super(msg, ErrorCodes.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND);
  }
}

class ConflictError extends AppError {
  constructor(message, details = null) {
    super(message, ErrorCodes.RESOURCE_ALREADY_EXISTS, HttpStatus.CONFLICT, details);
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Too many requests, please try again later', retryAfterSeconds = 60) {
    super(message, ErrorCodes.RATE_LIMIT_EXCEEDED, HttpStatus.TOO_MANY_REQUESTS, { retryAfterSeconds });
  }
}

class CircuitBreakerOpenError extends AppError {
  constructor(serviceName) {
    super(`Circuit breaker is OPEN for service: ${serviceName}`, ErrorCodes.CIRCUIT_BREAKER_OPEN, HttpStatus.SERVICE_UNAVAILABLE, { serviceName });
  }
}

class ServiceUnavailableError extends AppError {
  constructor(serviceName, reason = 'Service is offline or unreachable') {
    super(`Service unavailable: ${serviceName} - ${reason}`, ErrorCodes.SERVICE_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE, { serviceName, reason });
  }
}

class DatabaseError extends AppError {
  constructor(message, query = null, originalError = null) {
    super(message, ErrorCodes.DATABASE_QUERY_ERROR, HttpStatus.INTERNAL_SERVER_ERROR, { query, original: originalError ? originalError.message : null });
  }
}

module.exports = {
  ErrorCodes,
  AppError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  CircuitBreakerOpenError,
  ServiceUnavailableError,
  DatabaseError
};
