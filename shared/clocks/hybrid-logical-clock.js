/**
 * NEXUSDIST - Hybrid Logical Clock (HLC) Engine
 * Implements Kulkarni et al. (2014) Hybrid Logical Clocks.
 * Monotonically combines NTP physical time $l$ with logical counter $c$
 * to guarantee causality tracking without unbounded clock drift.
 */

'use strict';

class HLCTimestamp {
  constructor(physical = Date.now(), logical = 0) {
    this.l = physical; // Physical component
    this.c = logical;  // Logical counter
  }

  compareTo(other) {
    if (this.l !== other.l) {
      return this.l - other.l;
    }
    return this.c - other.c;
  }

  toString() {
    return `${this.l}:${this.c}`;
  }

  static parse(str) {
    const [l, c] = str.split(':').map(Number);
    return new HLCTimestamp(l, c);
  }
}

class HybridLogicalClock {
  constructor(nodeId, maxDriftMs = 500) {
    this.nodeId = nodeId;
    this.maxDriftMs = maxDriftMs;
    this.time = new HLCTimestamp(Date.now(), 0);
  }

  /**
   * Send / Local Event: Advance clock monotonically
   */
  now() {
    const pt = Date.now();
    const lOld = this.time.l;
    const cOld = this.time.c;

    const lNew = Math.max(lOld, pt);
    const cNew = (lNew === lOld) ? cOld + 1 : 0;

    this.time = new HLCTimestamp(lNew, cNew);
    return this.time;
  }

  /**
   * Receive Event: Advance clock based on remote message timestamp
   */
  update(msgTimestamp) {
    const pt = Date.now();
    const lOld = this.time.l;
    const cOld = this.time.c;
    const lMsg = msgTimestamp.l;
    const cMsg = msgTimestamp.c;

    const lNew = Math.max(lOld, Math.max(pt, lMsg));

    let cNew;
    if (lNew === lOld && lNew === lMsg) {
      cNew = Math.max(cOld, cMsg) + 1;
    } else if (lNew === lOld) {
      cNew = cOld + 1;
    } else if (lNew === lMsg) {
      cNew = cMsg + 1;
    } else {
      cNew = 0;
    }

    if (Math.abs(lNew - pt) > this.maxDriftMs) {
      throw new Error(`Clock drift error: HLC offset ${Math.abs(lNew - pt)}ms exceeds max tolerance ${this.maxDriftMs}ms`);
    }

    this.time = new HLCTimestamp(lNew, cNew);
    return this.time;
  }
}

module.exports = {
  HLCTimestamp,
  HybridLogicalClock
};
