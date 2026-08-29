/**
 * NEXUSDIST - Google Spanner TrueTime API Simulator
 * Models GPS and atomic clock synchronization uncertainty intervals: $[t.earliest, t.latest]$.
 * Implements TrueTime Commit-Wait rule ($2\epsilon$ wait) for external linearizable consistency.
 */

'use strict';

class TTInterval {
  constructor(earliest, latest) {
    this.earliest = earliest;
    this.latest = latest;
    this.uncertainty = Math.round((latest - earliest) / 2);
  }

  toString() {
    return `[${this.earliest}, ${this.latest}] (ε=±${this.uncertainty}ms)`;
  }
}

class TrueTimeSimulator {
  constructor(maxEpsilonMs = 7) {
    this.maxEpsilonMs = maxEpsilonMs; // Typical GPS + Atomic clock uncertainty (e.g. ±7ms)
  }

  /**
   * TT.now(): Returns TrueTime bounded uncertainty interval
   */
  now() {
    const truePhysicalTime = Date.now();
    const currentEpsilon = Math.floor(Math.random() * (this.maxEpsilonMs - 1)) + 2;

    const earliest = truePhysicalTime - currentEpsilon;
    const latest = truePhysicalTime + currentEpsilon;

    return new TTInterval(earliest, latest);
  }

  /**
   * Commit-Wait Rule:
   * Transaction cannot commit and release locks until absolute time has guaranteed passed t.latest!
   */
  async commitWait(commitTimestamp) {
    const target = commitTimestamp.latest;
    const now = Date.now();
    const waitTimeMs = Math.max(0, target - now);

    if (waitTimeMs > 0) {
      await new Promise(resolve => setTimeout(resolve, waitTimeMs));
    }

    return {
      committedTimestamp: target,
      waitedMs: waitTimeMs
    };
  }
}

module.exports = {
  TTInterval,
  TrueTimeSimulator
};
