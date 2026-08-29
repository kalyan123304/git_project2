/**
 * NEXUSDIST Rate Limiter HTTP Middleware
 */

const { TokenBucketRateLimiter } = require('../rate-limiter');
const { RateLimitError } = require('../constants/errors');

class RateLimiterMiddleware {
  constructor(options = {}) {
    this.limiter = new TokenBucketRateLimiter({
      capacity: options.capacity || 200,
      refillRate: options.refillRate || 50
    });
  }

  middleware() {
    return (req, res, next) => {
      const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
      const key = `${clientIp}:${req.path}`;
      const result = this.limiter.consume(key, 1);

      res.setHeader('X-RateLimit-Limit', result.capacity);
      res.setHeader('X-RateLimit-Remaining', result.remaining);

      if (!result.allowed) {
        res.setHeader('Retry-After', Math.ceil(result.retryAfterMs / 1000));
        throw new RateLimitError('Rate limit exceeded', Math.ceil(result.retryAfterMs / 1000));
      }

      next();
    };
  }
}

module.exports = RateLimiterMiddleware;
