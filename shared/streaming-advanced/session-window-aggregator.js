/**
 * NEXUSDIST - Dynamic Session Window Aggregator
 * Groups streaming events into user sessions based on inactivity gaps ($G_{\text{gap}}$).
 * Automatically merges contiguous overlapping session windows when late events arrive.
 */

'use strict';

class SessionWindow {
  constructor(key, start, end, initialEvent) {
    this.key = key;
    this.start = start;
    this.end = end;
    this.events = [initialEvent];
  }

  merge(other) {
    this.start = Math.min(this.start, other.start);
    this.end = Math.max(this.end, other.end);
    this.events = this.events.concat(other.events).sort((a, b) => a.timestamp - b.timestamp);
  }
}

class SessionWindowAggregator {
  constructor(gapMs = 5000) {
    this.gapMs = gapMs;
    this.activeWindows = new Map(); // key -> Array<SessionWindow>
    this.closedSessions = [];
  }

  addEvent(key, event, timestamp = Date.now()) {
    if (!this.activeWindows.has(key)) {
      this.activeWindows.set(key, []);
    }

    const windows = this.activeWindows.get(key);
    const newWin = new SessionWindow(key, timestamp, timestamp + this.gapMs, { ...event, timestamp });

    // Merge overlapping windows
    const merged = [];
    let current = newWin;

    for (const w of windows) {
      if (current.start <= w.end && current.end >= w.start) {
        // Overlap detected -> merge!
        w.merge(current);
        current = w;
      } else {
        merged.push(w);
      }
    }

    merged.push(current);
    this.activeWindows.set(key, merged);

    return {
      key,
      activeSessionCount: merged.length,
      sessionStart: new Date(current.start).toISOString(),
      sessionEnd: new Date(current.end).toISOString(),
      eventCount: current.events.length
    };
  }

  closeExpiredSessions(currentWatermark) {
    for (const [key, windows] of this.activeWindows.entries()) {
      const remaining = [];
      for (const w of windows) {
        if (w.end <= currentWatermark) {
          this.closedSessions.push(w);
        } else {
          remaining.push(w);
        }
      }
      this.activeWindows.set(key, remaining);
    }
  }

  getSnapshot() {
    let totalActive = 0;
    for (const wins of this.activeWindows.values()) {
      totalActive += wins.length;
    }
    return {
      gapMs: this.gapMs,
      totalActiveSessions: totalActive,
      totalClosedSessions: this.closedSessions.length
    };
  }
}

module.exports = SessionWindowAggregator;
