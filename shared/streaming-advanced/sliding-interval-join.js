/**
 * NEXUSDIST - Streaming Sliding Interval Join Engine
 * Joins two infinite real-time event streams where event timestamps fall within a dynamic window:
 * $E_1.\text{time} - \text{lowerBound} \le E_2.\text{time} \le E_1.\text{time} + \text{upperBound}$.
 */

'use strict';

class StreamIntervalJoin {
  constructor(leftStreamName, rightStreamName, lowerBoundMs = 5000, upperBoundMs = 5000, joinKey = 'id') {
    this.leftStream = leftStreamName;
    this.rightStream = rightStreamName;
    this.lowerBound = lowerBoundMs;
    this.upperBound = upperBoundMs;
    this.joinKey = joinKey;

    this.leftBuffer = [];  // Array of { event, timestamp }
    this.rightBuffer = []; // Array of { event, timestamp }
    this.matchedPairs = [];
  }

  processLeftEvent(event, timestamp = Date.now()) {
    this.leftBuffer.push({ event, timestamp });
    const keyVal = event[this.joinKey];

    // Probe right buffer for matches
    for (const r of this.rightBuffer) {
      if (r.event[this.joinKey] === keyVal) {
        const timeDiff = r.timestamp - timestamp;
        if (timeDiff >= -this.lowerBound && timeDiff <= this.upperBound) {
          const match = {
            left: event,
            right: r.event,
            leftTime: new Date(timestamp).toISOString(),
            rightTime: new Date(r.timestamp).toISOString(),
            timeDiffMs: timeDiff
          };
          this.matchedPairs.push(match);
        }
      }
    }

    this._evictOldEvents(timestamp);
  }

  processRightEvent(event, timestamp = Date.now()) {
    this.rightBuffer.push({ event, timestamp });
    const keyVal = event[this.joinKey];

    // Probe left buffer for matches
    for (const l of this.leftBuffer) {
      if (l.event[this.joinKey] === keyVal) {
        const timeDiff = timestamp - l.timestamp;
        if (timeDiff >= -this.lowerBound && timeDiff <= this.upperBound) {
          const match = {
            left: l.event,
            right: event,
            leftTime: new Date(l.timestamp).toISOString(),
            rightTime: new Date(timestamp).toISOString(),
            timeDiffMs: timeDiff
          };
          this.matchedPairs.push(match);
        }
      }
    }

    this._evictOldEvents(timestamp);
  }

  _evictOldEvents(currentTime) {
    const horizon = currentTime - (this.lowerBound + this.upperBound + 60000);
    this.leftBuffer = this.leftBuffer.filter(e => e.timestamp >= horizon);
    this.rightBuffer = this.rightBuffer.filter(e => e.timestamp >= horizon);
  }

  getMatches() {
    return this.matchedPairs;
  }
}

module.exports = StreamIntervalJoin;
