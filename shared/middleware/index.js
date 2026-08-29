/**
 * NEXUSDIST Middleware Module Aggregator
 */

const AuthGuard = require('./auth-guard');
const RateLimiterMiddleware = require('./rate-limiter-mw');
const createTracingMiddleware = require('./tracer-mw');
const MetricsMiddleware = require('./metrics-mw');
const createErrorHandler = require('./error-handler');

module.exports = {
  AuthGuard,
  RateLimiterMiddleware,
  createTracingMiddleware,
  MetricsMiddleware,
  createErrorHandler
};
