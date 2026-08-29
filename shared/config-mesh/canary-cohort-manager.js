/**
 * NEXUSDIST - Dynamic Canary Cohort & Rollout Manager
 * Consistently assigns users/requests to Canary vs Baseline cohorts
 * using cryptographic hashing ($H(\text{userId}) \pmod{100} < \text{percent}$)
 * to support zero-downtime canary deployments with instant rollback.
 */

'use strict';

const crypto = require('crypto');

class CanaryCohortManager {
  constructor(canaryPercentage = 10) {
    this.canaryPercentage = canaryPercentage; // 0 to 100
    this.overrides = new Map();               // userId -> 'CANARY' | 'BASELINE'
  }

  setPercentage(percent) {
    this.canaryPercentage = Math.max(0, Math.min(100, percent));
  }

  setOverride(userId, cohort) {
    this.overrides.set(userId, cohort);
  }

  /**
   * Determine cohort for user/request
   */
  getCohort(userId) {
    if (this.overrides.has(userId)) {
      return this.overrides.get(userId);
    }

    // Consistent hash modulo 100
    const hash = crypto.createHash('md5').update(String(userId)).digest().readUInt32BE(0);
    const bucket = hash % 100;

    return bucket < this.canaryPercentage ? 'CANARY' : 'BASELINE';
  }

  getSnapshot() {
    return {
      canaryPercentage: this.canaryPercentage,
      overridesCount: this.overrides.size,
      status: this.canaryPercentage === 0 ? 'DISABLED' : this.canaryPercentage === 100 ? 'FULLY_ROLLED_OUT' : 'CANARY_ACTIVE'
    };
  }
}

module.exports = CanaryCohortManager;
