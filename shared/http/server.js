/**
 * NEXUSDIST High-Performance Microservice HTTP Server
 * Built with native Node.js HTTP, supporting CORS, JSON parsing, middleware pipeline,
 * request context, distributed tracing, and graceful shutdown.
 */

const http = require('http');
const Router = require('./router');
const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');
const TraceContext = require('../tracing/trace-context');
const { getTracer } = require('../tracing/tracer');
const { AppError } = require('../constants/errors');

class MicroServiceServer {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.port = options.port || 3000;
    this.logger = getLogger(serviceName);
    this.tracer = getTracer(serviceName);
    this.router = new Router();
    this.server = null;
    this.middlewares = [];

    // Setup standard middleware
    this._setupDefaultMiddleware();
  }

  _setupDefaultMiddleware() {
    // 1. CORS Headers
    this.use((req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-trace-id, x-span-id, x-request-id, traceparent, baggage');
      res.setHeader('Access-Control-Max-Age', '86400');

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        return res.end();
      }
      next();
    });

    // 2. Request context & Distributed Tracing
    this.use((req, res, next) => {
      req.requestId = req.headers['x-request-id'] || prefixedId('req');
      res.setHeader('x-request-id', req.requestId);

      // Parse W3C traceparent or custom headers
      const traceParentHeader = req.headers['traceparent'];
      let traceCtx = null;

      if (traceParentHeader) {
        traceCtx = TraceContext.fromTraceParent(traceParentHeader);
      } else if (req.headers['x-trace-id']) {
        traceCtx = new TraceContext({
          traceId: req.headers['x-trace-id'],
          parentSpanId: req.headers['x-span-id'] || null
        });
      } else {
        traceCtx = new TraceContext();
      }

      req.traceContext = traceCtx;
      res.setHeader('x-trace-id', traceCtx.traceId);
      res.setHeader('x-span-id', traceCtx.spanId);
      res.setHeader('traceparent', traceCtx.toTraceParent());

      next();
    });

    // 3. Response JSON Helper
    this.use((req, res, next) => {
      res.json = (data, statusCode = 200) => {
        if (res.headersSent) return;
        res.statusCode = statusCode;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(data));
      };

      res.success = (data, statusCode = 200, meta = {}) => {
        res.json({
          success: true,
          data,
          meta: {
            service: this.serviceName,
            requestId: req.requestId,
            traceId: req.traceContext?.traceId,
            timestamp: new Date().toISOString(),
            ...meta
          }
        }, statusCode);
      };

      res.error = (message, statusCode = 500, errorCode = 'ERR_INTERNAL', details = null) => {
        res.json({
          success: false,
          error: {
            message,
            code: errorCode,
            statusCode,
            details,
            service: this.serviceName,
            requestId: req.requestId,
            traceId: req.traceContext?.traceId,
            timestamp: new Date().toISOString()
          }
        }, statusCode);
      };

      next();
    });

    // 4. JSON Body Parser
    this.use(async (req, res, next) => {
      if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        let rawBody = '';
        req.setEncoding('utf8');

        req.on('data', chunk => {
          rawBody += chunk;
          if (rawBody.length > 5 * 1024 * 1024) { // 5MB limit
            res.error('Payload Too Large', 413, 'ERR_PAYLOAD_TOO_LARGE');
            req.destroy();
          }
        });

        req.on('end', () => {
          if (rawBody) {
            try {
              req.body = JSON.parse(rawBody);
            } catch {
              req.body = rawBody;
            }
          } else {
            req.body = {};
          }
          next();
        });
      } else {
        req.body = {};
        next();
      }
    });
  }

  use(...args) {
    this.router.use(...args);
    return this;
  }

  get(path, ...handlers) {
    this.router.get(path, ...handlers);
    return this;
  }

  post(path, ...handlers) {
    this.router.post(path, ...handlers);
    return this;
  }

  put(path, ...handlers) {
    this.router.put(path, ...handlers);
    return this;
  }

  patch(path, ...handlers) {
    this.router.patch(path, ...handlers);
    return this;
  }

  delete(path, ...handlers) {
    this.router.delete(path, ...handlers);
    return this;
  }

  listen(port = this.port) {
    this.port = port;
    this.server = http.createServer(async (req, res) => {
      const startTime = Date.now();

      try {
        await this.router.handle(req, res);
      } catch (err) {
        const duration = Date.now() - startTime;
        this.logger.error(`Unhandled request error on ${req.method} ${req.url} (${duration}ms): ${err.message}`, err);

        if (!res.headersSent) {
          if (err instanceof AppError) {
            res.error(err.message, err.statusCode, err.code, err.details);
          } else {
            res.error(err.message || 'Internal Server Error', 500, 'ERR_INTERNAL');
          }
        }
      }
    });

    return new Promise((resolve) => {
      this.server.listen(this.port, () => {
        this.logger.info(`Microservice '${this.serviceName}' listening on http://localhost:${this.port}`);
        resolve(this.server);
      });
    });
  }

  close() {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          this.logger.info(`Server closed for '${this.serviceName}'`);
          resolve();
        });
      } else {
        resolve();
      }
    });
  }
}

module.exports = MicroServiceServer;
