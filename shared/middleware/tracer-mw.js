/**
 * NEXUSDIST Distributed Tracing Middleware
 * Automatically initiates server spans for HTTP requests and closes them on finish
 */

const { SpanKind } = require('../tracing/span');
const { getTracer } = require('../tracing/tracer');

function createTracingMiddleware(serviceName) {
  const tracer = getTracer(serviceName);

  return (req, res, next) => {
    const spanName = `HTTP ${req.method} ${req.path}`;
    const span = tracer.startSpan(spanName, {
      kind: SpanKind.SERVER,
      parentContext: req.traceContext,
      attributes: {
        'http.method': req.method,
        'http.url': req.url,
        'http.path': req.path,
        'http.client_ip': req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
        'http.user_agent': req.headers['user-agent'] || ''
      }
    });

    req.span = span;

    const originalEnd = res.end;
    res.end = function (...args) {
      span.setAttribute('http.status_code', res.statusCode);
      if (res.statusCode >= 500) {
        span.setStatus('ERROR', `HTTP ${res.statusCode}`);
      } else {
        span.setStatus('OK');
      }
      span.end();
      return originalEnd.apply(this, args);
    };

    next();
  };
}

module.exports = createTracingMiddleware;
