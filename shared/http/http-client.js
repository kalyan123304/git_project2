/**
 * NEXUSDIST Resilient HTTP Client
 * Features connection keep-alive, retry policy, timeout protection,
 * circuit breaker integration, and distributed trace headers propagation
 */

const http = require('http');
const https = require('https');
const { getLogger } = require('../utils/logger');
const RetryPolicy = require('../resilience/retry-policy');

class HttpClient {
  constructor(options = {}) {
    this.logger = getLogger('http-client');
    this.timeoutMs = options.timeoutMs || 10000;
    this.retryPolicy = new RetryPolicy({
      maxAttempts: options.maxRetries || 3,
      initialDelayMs: 200,
      retryIf: (err) => err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT' || err.statusCode >= 500
    });

    this.httpAgent = new http.Agent({ keepAlive: true, maxSockets: 100 });
    this.httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 100 });
  }

  async request(urlStr, options = {}) {
    const {
      method = 'GET',
      headers = {},
      body = null,
      timeout = this.timeoutMs,
      traceContext = null
    } = options;

    const requestHeaders = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...headers
    };

    // Propagate W3C TraceContext headers
    if (traceContext) {
      if (traceContext.toTraceParent) {
        requestHeaders['traceparent'] = traceContext.toTraceParent();
        requestHeaders['x-trace-id'] = traceContext.traceId;
        requestHeaders['x-span-id'] = traceContext.spanId;
      } else if (traceContext.traceId) {
        requestHeaders['x-trace-id'] = traceContext.traceId;
        requestHeaders['x-span-id'] = traceContext.spanId || '';
      }
    }

    const payload = body && typeof body === 'object' ? JSON.stringify(body) : body;
    if (payload) {
      requestHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    return await this.retryPolicy.execute(async ({ attempt }) => {
      return new Promise((resolve, reject) => {
        try {
          const parsedUrl = new URL(urlStr);
          const isHttps = parsedUrl.protocol === 'https:';
          const transport = isHttps ? https : http;
          const agent = isHttps ? this.httpsAgent : this.httpAgent;

          const req = transport.request(
            {
              hostname: parsedUrl.hostname,
              port: parsedUrl.port || (isHttps ? 443 : 80),
              path: `${parsedUrl.pathname}${parsedUrl.search}`,
              method: method.toUpperCase(),
              headers: requestHeaders,
              agent,
              timeout
            },
            (res) => {
              let responseBody = '';
              res.setEncoding('utf8');

              res.on('data', chunk => { responseBody += chunk; });
              res.on('end', () => {
                let parsed = null;
                const contentType = res.headers['content-type'] || '';
                if (contentType.includes('application/json')) {
                  try { parsed = JSON.parse(responseBody); } catch { parsed = responseBody; }
                } else {
                  parsed = responseBody;
                }

                if (res.statusCode >= 200 && res.statusCode < 300) {
                  resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    data: parsed
                  });
                } else {
                  const error = new Error(`HTTP Request failed with status ${res.statusCode}`);
                  error.statusCode = res.statusCode;
                  error.status = res.statusCode;
                  error.data = parsed;
                  error.headers = res.headers;
                  reject(error);
                }
              });
            }
          );

          req.on('timeout', () => {
            req.destroy();
            const err = new Error(`HTTP Timeout after ${timeout}ms: ${method} ${urlStr}`);
            err.code = 'ETIMEDOUT';
            reject(err);
          });

          req.on('error', err => reject(err));

          if (payload) {
            req.write(payload);
          }
          req.end();
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  get(url, options = {}) {
    return this.request(url, { ...options, method: 'GET' });
  }

  post(url, body, options = {}) {
    return this.request(url, { ...options, method: 'POST', body });
  }

  put(url, body, options = {}) {
    return this.request(url, { ...options, method: 'PUT', body });
  }

  delete(url, options = {}) {
    return this.request(url, { ...options, method: 'DELETE' });
  }
}

const defaultHttpClient = new HttpClient();

module.exports = {
  HttpClient,
  httpClient: defaultHttpClient
};
