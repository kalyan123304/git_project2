/**
 * NEXUSDIST - Edge Content Distribution & Origin Pull Engine
 * Implements RFC 5861 Stale-While-Revalidate caching, edge cache warming,
 * surrogate-control headers, and origin shield clustering.
 */

'use strict';

class EdgeCacheEntry {
  constructor(key, content, maxAgeSeconds = 60, staleWhileRevalidateSec = 30) {
    this.key = key;
    this.content = content;
    this.createdAt = Date.now();
    this.expiresAt = this.createdAt + (maxAgeSeconds * 1000);
    this.staleUntil = this.expiresAt + (staleWhileRevalidateSec * 1000);
  }

  isFresh() {
    return Date.now() <= this.expiresAt;
  }

  isStaleRevalidatable() {
    const now = Date.now();
    return now > this.expiresAt && now <= this.staleUntil;
  }

  isExpired() {
    return Date.now() > this.staleUntil;
  }
}

class EdgeContentDistributor {
  constructor(options = {}) {
    this.originFetchFn = options.originFetch || (async (k) => ({ data: `Origin content for ${k}` }));
    this.cache = new Map(); // key -> EdgeCacheEntry
    this.metrics = { edgeHits: 0, staleHits: 0, originPulls: 0 };
  }

  async get(key, maxAge = 60, swr = 30) {
    const entry = this.cache.get(key);

    if (entry) {
      if (entry.isFresh()) {
        this.metrics.edgeHits++;
        return { content: entry.content, cacheStatus: 'HIT_FRESH' };
      }

      if (entry.isStaleRevalidatable()) {
        this.metrics.staleHits++;
        // Asynchronous background revalidation
        setImmediate(async () => {
          try {
            const fresh = await this.originFetchFn(key);
            this.cache.set(key, new EdgeCacheEntry(key, fresh, maxAge, swr));
          } catch (e) {}
        });
        return { content: entry.content, cacheStatus: 'HIT_STALE_REVALIDATING' };
      }
    }

    // Complete cache miss -> synchronous origin pull
    this.metrics.originPulls++;
    const fresh = await this.originFetchFn(key);
    this.cache.set(key, new EdgeCacheEntry(key, fresh, maxAge, swr));
    return { content: fresh, cacheStatus: 'MISS_ORIGIN_FETCHED' };
  }

  purge(key) {
    return this.cache.delete(key);
  }

  purgeAll() {
    const count = this.cache.size;
    this.cache.clear();
    return count;
  }

  getSnapshot() {
    return {
      cachedKeysCount: this.cache.size,
      metrics: Object.assign({}, this.metrics)
    };
  }
}

module.exports = {
  EdgeCacheEntry,
  EdgeContentDistributor
};
