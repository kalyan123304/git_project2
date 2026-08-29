/**
 * NEXUSDIST - Event-Time Watermark & Late-Data Side Output Engine
 * Generates continuous monotone event-time watermarks based on Bounded-Out-of-Orderness ($W(t) = \max(T) - \Delta$),
 * closes time windows when watermarks advance past window boundaries,
 * and diverts late arrival events to dead-letter side outputs.
 */

'use strict';

class WatermarkGenerator {
  constructor(maxOutOfOrdernessMs = 3000) {
    this.maxOutOfOrderness = maxOutOfOrdernessMs;
    this.maxObservedTimestamp = 0;
    this.currentWatermark = 0;
    this.lateEventsSideOutput = [];
  }

  /**
   * Process event and emit updated watermark
   */
  processEvent(event, eventTimestamp) {
    // 1. Check if event is already late (behind current watermark)
    if (eventTimestamp < this.currentWatermark) {
      this.lateEventsSideOutput.push({
        event,
        eventTimestamp,
        currentWatermark: this.currentWatermark,
        latenessMs: this.currentWatermark - eventTimestamp
      });
      return { eventType: 'LATE_DROPPED_TO_SIDE_OUTPUT', watermark: this.currentWatermark };
    }

    // 2. Track maximum observed event time
    this.maxObservedTimestamp = Math.max(this.maxObservedTimestamp, eventTimestamp);

    // 3. Monotonically advance watermark
    const candidateWatermark = this.maxObservedTimestamp - this.maxOutOfOrderness;
    this.currentWatermark = Math.max(this.currentWatermark, candidateWatermark);

    return {
      eventType: 'PROCESSED',
      eventTimestamp,
      currentWatermark: this.currentWatermark,
      maxObserved: this.maxObservedTimestamp
    };
  }

  getSnapshot() {
    return {
      maxObservedTimestamp: this.maxObservedTimestamp,
      currentWatermark: this.currentWatermark,
      maxOutOfOrdernessMs: this.maxOutOfOrderness,
      lateEventsDivertedCount: this.lateEventsSideOutput.length
    };
  }
}

module.exports = WatermarkGenerator;
