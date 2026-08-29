/**
 * NEXUSDIST - RFC 9111 HTTP Caching Proxy & Surrogate Key Invalidator
 * Implements standard HTTP caching headers (`Cache-Control: max-age=...`, `ETag`, `If-None-Match`),
 * 304 Not Modified responses, and targeted cache invalidation via Surrogate-Keys / Cache-Tags.
 */

'use strict';

const crypto = require('crypto');

class CachedHTTPResponse {
  constructor(statusCode, headers, body, maxAgeSec = 60, surrogateKeys = []) {
    this.statusCode = statusCode;
    this.headers = Object.assign({}, headers);
    this.body = body;
    this.createdAt = Date.now();
    this.expiresAt = this.createdAt + (maxAgeSec * 1000);
    this.etag = crypto.createHash('md5').update(body).digest('hex');
    this.surrogateKeys = new Set(surrogateKeys);
  }

  isFresh() {
    return Date.now() <= this.expiresAt;
  }
}

class ResponseCachingProxy {
  constructor() {
    this.cache = new Map(); // cacheKey (URL) -> CachedHTTPResponse
    this.surrogateKeyIndex = new Map(); // surrogateKey -> Set(cacheKey)
    this.hits = 0;
    this.misses = 0;
  }

  serve(url, requestHeaders = {}) {
    const cached = this.cache.get(url);

    if (cached && cached.isFresh()) {
      // Check Conditional If-None-Match
      if (requestHeaders['if-none-match'] === cached.etag) {
        this.hits++;
        return {
          statusCode: 304,
          headers: { ETag: cached.etag, 'X-Cache': 'HIT_CONDITIONAL_304' },
          body: null
        };
      }

      this.hits++;
      return {
        statusCode: cached.statusCode,
        headers: { ...cached.headers, ETag: cached.etag, 'X-Cache': 'HIT' },
        body: cached.body
      };
    }

    this.misses++;
    return null; // Cache Miss -> Forward upstream
  }

  cacheResponse(url, statusCode, headers, body, maxAgeSec = 60, surrogateKeys = []) {
    const entry = new CachedHTTPResponse(statusCode, headers, body, maxAgeSec, surrogateKeys);
    this.cache.set(url, entry);

    for (const key of surrogateKeys) {
      if (!this.surrogateKeyIndex.has(key)) {
        this.surrogateKeyIndex.set(key, new Set());
      }
      this.surrogateKeyIndex.get(key).add(url);
    }
  }

  /**
   * Fast Invalidation by Surrogate Key (e.g. invalidate all URLs tagged with 'user_123')
   */
  invalidateByTag(tag) {
    const urls = this.surrogateKeyIndex.get(tag);
    if (!urls) return 0;

    let count = 0;
    for (const u of urls) {
      this.cache.delete(u);
      count++;
    }

    this.surrogateKeyIndex.delete(tag);
    return count;
  }
}

module.exports = {
  CachedHTTPResponse,
  ResponseCachingProxy
};
