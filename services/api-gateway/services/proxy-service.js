/**
 * NEXUSDIST API Gateway - Reverse Proxy Service
 * Forwards requests with circuit breaker protection, distributed trace headers, and metrics
 */

const { httpClient } = require('../../../shared/http');
const routingEngine = require('./routing-engine');
const { circuitBreakerManager } = require('../../../shared/circuit-breaker/circuit-breaker-manager');
const { getLogger } = require('../../../shared/utils/logger');
const TimeUtils = require('../../../shared/utils/time');
const { getTracer } = require('../../../shared/tracing/tracer');
const { SpanKind } = require('../../../shared/tracing/span');

class ProxyService {
  constructor() {
    this.logger = getLogger('gateway:proxy');
    this.tracer = getTracer('api-gateway');
  }

  async forward(req, res, targetRoute) {
    const { serviceName, targetPath } = targetRoute;
    const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';

    const instance = routingEngine.resolveTargetInstance(serviceName, { clientIp });
    const targetUrl = `${instance.url}${targetPath}${req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : ''}`;

    const breaker = circuitBreakerManager.getBreaker(serviceName);
    const balancer = routingEngine.balancers.get(serviceName);

    if (balancer) {
      balancer.recordConnectionStart(instance.id);
    }

    const timer = TimeUtils.startTimer();

    // Execute with circuit breaker protection and child span
    const span = this.tracer.startSpan(`PROXY ${serviceName}`, {
      kind: SpanKind.CLIENT,
      parentContext: req.traceContext,
      attributes: {
        'peer.service': serviceName,
        'http.target_url': targetUrl,
        'http.method': req.method
      }
    });

    try {
      const response = await breaker.execute(async () => {
        return await httpClient.request(targetUrl, {
          method: req.method,
          headers: {
            ...req.headers,
            host: undefined // Strip host to prevent backend host mismatch
          },
          body: req.body,
          traceContext: req.traceContext
        });
      }, (fallbackErr) => {
        // Fallback response when circuit breaker is open or downstream fails
        return {
          status: 503,
          headers: { 'content-type': 'application/json' },
          data: {
            success: false,
            fallback: true,
            error: {
              code: 'ERR_SERVICE_DEGRADED',
              message: `Service '${serviceName}' is currently degraded or unavailable (Circuit Breaker active).`,
              service: serviceName,
              timestamp: new Date().toISOString()
            }
          }
        };
      });

      const durationMs = timer();
      if (balancer) {
        balancer.recordConnectionEnd(instance.id, durationMs, response.status >= 500);
      }

      span.setAttribute('http.status_code', response.status);
      span.setStatus(response.status >= 500 ? 'ERROR' : 'OK');
      span.end();

      // Forward response headers and body
      res.statusCode = response.status;
      for (const [headerName, headerValue] of Object.entries(response.headers)) {
        if (!['content-length', 'transfer-encoding', 'connection'].includes(headerName.toLowerCase())) {
          res.setHeader(headerName, headerValue);
        }
      }

      res.setHeader('x-proxied-by', 'nexusdist-gateway');
      res.setHeader('x-target-service', serviceName);
      res.setHeader('x-response-time-ms', Math.round(durationMs * 100) / 100);

      const responseBody = typeof response.data === 'object' ? JSON.stringify(response.data) : response.data;
      res.end(responseBody);
    } catch (err) {
      const durationMs = timer();
      if (balancer) {
        balancer.recordConnectionEnd(instance.id, durationMs, true);
      }

      span.recordException(err);
      span.end();

      this.logger.error(`Proxy forwarding error to ${serviceName} (${targetUrl}): ${err.message}`);
      res.error(err.message, err.statusCode || 502, err.code || 'ERR_BAD_GATEWAY', {
        targetService: serviceName,
        targetUrl
      });
    }
  }
}

module.exports = new ProxyService();
