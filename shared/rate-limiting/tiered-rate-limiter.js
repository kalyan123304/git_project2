/**
 * NEXUSDIST Multi-Tier Dynamic Rate Limiter
 * Implements differentiated rate limiting based on client identity and subscription tier:
 * - Anonymous: 60 req/min
 * - Standard / User: 300 req/min
 * - Enterprise / Admin: 1,200 req/min
 */

'use strict';

const { TokenBucketRateLimiter } = require('../rate-limiter');

const DEFAULT_TIERS = {
  anonymous: { capacity: 60, refillRate: 1 },
  standard: { capacity: 300, refillRate: 5 },
  enterprise: { capacity: 1200, refillRate: 20 },
  internal: { capacity: 10000, refillRate: 1000 }
};

class TieredRateLimiter {
  constructor(customTiers = {}) {
    this.tierConfigs = { ...DEFAULT_TIERS, ...customTiers };
    this.limiters = new Map();

    for (const [tierName, config] of Object.entries(this.tierConfigs)) {
      this.limiters.set(tierName, new TokenBucketRateLimiter(config));
    }
  }

  /**
   * Determine rate limit tier from request headers or user context
   * @param {Object} req - Request metadata or object
   * @returns {string} Tier identifier
   */
  resolveTier(req = {}) {
    const role = req.user?.role || req.headers?.['x-user-role'];
    const apiKey = req.headers?.['x-api-key'];

    if (role === 'admin' || role === 'enterprise' || req.headers?.['x-internal-service']) {
      return 'enterprise';
    }
    if (apiKey || role === 'user' || req.user?.id) {
      return 'standard';
    }
    return 'anonymous';
  }

  /**
   * Evaluate rate limit consumption for a given key and tier
   * @param {string} key - Client identifier (e.g. IP or User ID)
   * @param {string} tier - Tier name
   * @param {number} tokens - Number of tokens to consume
   */
  consume(key, tier = 'anonymous', tokens = 1) {
    const selectedTier = this.limiters.has(tier) ? tier : 'anonymous';
    const limiter = this.limiters.get(selectedTier);

    const result = limiter.consume(key, tokens);
    return {
      ...result,
      tier: selectedTier
    };
  }

  /**
   * Get configuration for a specific tier
   */
  getTierConfig(tier) {
    return this.tierConfigs[tier] || this.tierConfigs.anonymous;
  }
}

module.exports = TieredRateLimiter;
