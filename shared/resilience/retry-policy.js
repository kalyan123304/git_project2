/**
 * NEXUSDIST Resilience - Retry Policy with Exponential Backoff and Jitter
 * Implements Full Jitter and Equal Jitter algorithms (AWS Architecture guidance)
 */

const TimeUtils = require('../utils/time');
const { getLogger } = require('../utils/logger');

class RetryPolicy {
  constructor(options = {}) {
    this.maxAttempts = options.maxAttempts || 3;
    this.initialDelayMs = options.initialDelayMs || 200;
    this.maxDelayMs = options.maxDelayMs || 5000;
    this.backoffMultiplier = options.backoffMultiplier || 2;
    this.jitter = options.jitter || 'FULL'; // 'FULL', 'EQUAL', or 'NONE'
    this.retryIf = options.retryIf || ((err) => true);
    this.logger = getLogger('retry-policy');
  }

  _calculateDelay(attempt) {
    const baseDelay = Math.min(
      this.maxDelayMs,
      this.initialDelayMs * Math.pow(this.backoffMultiplier, attempt - 1)
    );

    if (this.jitter === 'FULL') {
      return Math.floor(Math.random() * baseDelay);
    } else if (this.jitter === 'EQUAL') {
      const half = baseDelay / 2;
      return Math.floor(half + Math.random() * half);
    }

    return baseDelay;
  }

  async execute(action, context = {}) {
    let attempt = 0;
    let lastError = null;

    while (attempt < this.maxAttempts) {
      attempt++;
      try {
        const result = await action({ attempt, maxAttempts: this.maxAttempts });
        return result;
      } catch (err) {
        lastError = err;

        if (attempt >= this.maxAttempts || !this.retryIf(err)) {
          this.logger.warn(`Retry aborted after ${attempt} attempts: ${err.message}`);
          throw err;
        }

        const delay = this._calculateDelay(attempt);
        this.logger.info(`Attempt ${attempt}/${this.maxAttempts} failed (${err.message}). Retrying in ${delay}ms...`);
        await TimeUtils.sleep(delay);
      }
    }

    throw lastError;
  }
}

module.exports = RetryPolicy;
