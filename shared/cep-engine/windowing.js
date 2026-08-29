/**
 * NEXUSDIST - Complex Event Processing (CEP) Windowing Engine
 * Implements Tumbling Windows, Sliding Windows, and Session Windows (inactivity gap).
 * Aggregates streaming metrics with watermarking and late-event handling.
 */

'use strict';

class Window {
  constructor(start, end) {
    this.start = start;
    this.end = end;
    this.events = [];
  }

  addEvent(event) {
    this.events.push(event);
  }
}

class TumblingWindowEngine {
  constructor(windowSizeMs = 10000, aggregateFn = null) {
    this.windowSizeMs = windowSizeMs;
    this.aggregateFn = aggregateFn || ((events) => ({ count: events.length }));
    this.windows = new Map(); // windowStart -> Window
  }

  processEvent(event, timestamp = Date.now()) {
    const windowStart = Math.floor(timestamp / this.windowSizeMs) * this.windowSizeMs;
    const windowEnd = windowStart + this.windowSizeMs;

    if (!this.windows.has(windowStart)) {
      this.windows.set(windowStart, new Window(windowStart, windowEnd));
    }

    const win = this.windows.get(windowStart);
    win.addEvent(event);
  }

  emitClosedWindows(watermarkTimestamp) {
    const emitted = [];
    for (const [start, win] of this.windows.entries()) {
      if (win.end <= watermarkTimestamp) {
        emitted.push({
          windowStart: new Date(win.start).toISOString(),
          windowEnd: new Date(win.end).toISOString(),
          aggregate: this.aggregateFn(win.events),
          eventsCount: win.events.length
        });
        this.windows.delete(start);
      }
    }
    return emitted;
  }
}

class SlidingWindowEngine {
  constructor(windowSizeMs = 30000, slideStepMs = 5000, aggregateFn = null) {
    this.windowSizeMs = windowSizeMs;
    this.slideStepMs = slideStepMs;
    this.aggregateFn = aggregateFn || ((events) => ({ count: events.length }));
    this.events = []; // Array of { event, timestamp }
  }

  processEvent(event, timestamp = Date.now()) {
    this.events.push({ event, timestamp });
  }

  evaluateCurrentWindow(now = Date.now()) {
    const windowStart = now - this.windowSizeMs;
    // Retain only events within window
    this.events = this.events.filter(e => e.timestamp >= windowStart);

    const windowEvents = this.events.map(e => e.event);
    return {
      windowStart: new Date(windowStart).toISOString(),
      windowEnd: new Date(now).toISOString(),
      aggregate: this.aggregateFn(windowEvents),
      eventsCount: windowEvents.length
    };
  }
}

class SessionWindowEngine {
  constructor(inactivityGapMs = 15000, aggregateFn = null) {
    this.gapMs = inactivityGapMs;
    this.aggregateFn = aggregateFn || ((events) => ({ count: events.length }));
    this.activeSessions = new Map(); // key -> { sessionStart, lastActive, events: [] }
  }

  processEvent(key, event, timestamp = Date.now()) {
    let session = this.activeSessions.get(key);

    if (!session || (timestamp - session.lastActive) > this.gapMs) {
      // Previous session expired, emit or start new
      session = {
        sessionStart: timestamp,
        lastActive: timestamp,
        events: [event]
      };
      this.activeSessions.set(key, session);
    } else {
      session.events.push(event);
      session.lastActive = timestamp;
    }
  }

  getSessionsSummary() {
    const summaries = [];
    for (const [key, sess] of this.activeSessions.entries()) {
      summaries.push({
        key,
        sessionStart: new Date(sess.sessionStart).toISOString(),
        lastActive: new Date(sess.lastActive).toISOString(),
        durationMs: sess.lastActive - sess.sessionStart,
        eventCount: sess.events.length,
        aggregate: this.aggregateFn(sess.events)
      });
    }
    return summaries;
  }
}

module.exports = {
  Window,
  TumblingWindowEngine,
  SlidingWindowEngine,
  SessionWindowEngine
};
