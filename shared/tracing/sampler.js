/**
 * NEXUSDIST Trace Sampler
 * Implements probabilistic, rate-limiting, and parent-based sampling
 */

class Sampler {
  constructor(options = {}) {
    this.samplingRatio = options.samplingRatio !== undefined ? options.samplingRatio : 1.0;
    this.maxPerSecond = options.maxPerSecond || 500;
    this.lastSecond = Math.floor(Date.now() / 1000);
    this.countThisSecond = 0;
  }

  shouldSample(traceId, parentContext = null) {
    // If parent exists and was sampled, respect parent decision
    if (parentContext && parentContext.sampled !== undefined) {
      return parentContext.sampled;
    }

    // Rate-limiting check
    const currentSecond = Math.floor(Date.now() / 1000);
    if (currentSecond !== this.lastSecond) {
      this.lastSecond = currentSecond;
      this.countThisSecond = 0;
    }

    if (this.countThisSecond >= this.maxPerSecond) {
      return false;
    }

    if (this.samplingRatio >= 1.0) {
      this.countThisSecond++;
      return true;
    }

    if (this.samplingRatio <= 0.0) {
      return false;
    }

    // Probabilistic hash-based sampling on traceId for deterministic decisions across services
    if (traceId && typeof traceId === 'string' && traceId.length >= 8) {
      const hashInt = parseInt(traceId.substring(traceId.length - 8), 16);
      const normalized = (hashInt % 10000) / 10000;
      const sampled = normalized < this.samplingRatio;
      if (sampled) this.countThisSecond++;
      return sampled;
    }

    const sampled = Math.random() < this.samplingRatio;
    if (sampled) this.countThisSecond++;
    return sampled;
  }
}

module.exports = Sampler;
