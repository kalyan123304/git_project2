/**
 * NEXUSDIST - Sliding Window Counter Hybrid Rate Limiter
 * Combines Sliding Window Log precision with Fixed Window Counter memory efficiency.
 * Smooths traffic across window boundaries with sub-millisecond accuracy.
 */

'use strict';

class SlidingWindowCounter {
  constructor(limit = 100, windowSizeMs = 60000) {
    this.limit = limit;
    this.windowSizeMs = windowSizeMs;
    this.counters = new Map(); // key -> { prevCount: number, currCount: number, currWindowStart: number }
  }

  isAllowed(key, cost = 1) {
    const now = Date.now();
    let entry = this.counters.get(key);

    if (!entry) {
      entry = { prevCount: 0, currCount: 0, currWindowStart: now };
      this.counters.set(key, entry);
    }

    const elapsed = now - entry.currWindowStart;

    // Slide window if elapsed >= windowSizeMs
    if (elapsed >= this.windowSizeMs) {
      const windowsPassed = Math.floor(elapsed / this.windowSizeMs);
      if (windowsPassed === 1) {
        entry.prevCount = entry.currCount;
      } else {
        entry.prevCount = 0; // Two or more windows passed without traffic
      }
      entry.currCount = 0;
      entry.currWindowStart = now - (elapsed % this.windowSizeMs);
    }

    // Calculate dynamic weighted request estimate:
    // estimated = prevCount * (1 - (now - start) / windowSize) + currCount
    const currentWindowOffset = now - entry.currWindowStart;
    const prevWeight = Math.max(0, 1 - (currentWindowOffset / this.windowSizeMs));
    const estimatedRequests = (entry.prevCount * prevWeight) + entry.currCount;

    if (estimatedRequests + cost <= this.limit) {
      entry.currCount += cost;
      return {
        allowed: true,
        remaining: Math.max(0, Math.floor(this.limit - (estimatedRequests + cost))),
        resetInMs: this.windowSizeMs - currentWindowOffset
      };
    }

    return {
      allowed: false,
      remaining: 0,
      resetInMs: this.windowSizeMs - currentWindowOffset
    };
  }

  reset(key) {
    this.counters.delete(key);
  }
}

module.exports = SlidingWindowCounter;
