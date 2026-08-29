/**
 * NEXUSDIST - Append-Only CQRS Event Store
 * Implements event sourcing with monotonic revision numbers, optimistic locking,
 * snapshot caching, and event stream subscription listeners.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');
const logger = getLogger('cqrs:event-store');

class DomainEvent {
  constructor(streamId, eventType, payload, expectedVersion) {
    this.eventId = prefixedId('evt');
    this.streamId = streamId;
    this.eventType = eventType;
    this.payload = payload;
    this.expectedVersion = expectedVersion;
    this.version = 0; // Assigned upon append
    this.timestamp = new Date().toISOString();
  }
}

class EventStore {
  constructor() {
    this.streams = new Map();     // streamId -> Array<DomainEvent>
    this.snapshots = new Map();   // streamId -> { version, state, timestamp }
    this.subscribers = [];        // Event listener callbacks
    this.globalEventLog = [];     // Total ordering of all events across cluster
  }

  /**
   * Append events to stream with Optimistic Concurrency Control
   */
  async appendToStream(streamId, events = [], expectedVersion = null) {
    if (!this.streams.has(streamId)) {
      this.streams.set(streamId, []);
    }

    const currentStream = this.streams.get(streamId);
    const currentVersion = currentStream.length;

    // Optimistic Concurrency Check
    if (expectedVersion !== null && expectedVersion !== currentVersion) {
      throw new Error(`Optimistic Concurrency Conflict on stream '${streamId}': expected version ${expectedVersion}, actual version ${currentVersion}`);
    }

    const appended = [];
    for (let i = 0; i < events.length; i++) {
      const ev = events[i] instanceof DomainEvent ? events[i] : new DomainEvent(streamId, events[i].type, events[i].payload, expectedVersion);
      ev.version = currentVersion + i + 1;
      currentStream.push(ev);
      this.globalEventLog.push(ev);
      appended.push(ev);

      // Publish to async projection subscribers
      this._notifySubscribers(ev);
    }

    logger.info(`Appended ${appended.length} events to stream '${streamId}' (new version: ${currentStream.length})`);
    return appended;
  }

  readStream(streamId, fromVersion = 0, count = 1000) {
    const stream = this.streams.get(streamId) || [];
    return stream.filter(e => e.version > fromVersion).slice(0, count);
  }

  saveSnapshot(streamId, version, state) {
    this.snapshots.set(streamId, {
      version,
      state: JSON.parse(JSON.stringify(state)),
      timestamp: new Date().toISOString()
    });
    logger.debug(`Saved snapshot for stream '${streamId}' at version ${version}`);
  }

  getSnapshot(streamId) {
    return this.snapshots.get(streamId) || null;
  }

  subscribe(callbackFn) {
    this.subscribers.push(callbackFn);
  }

  _notifySubscribers(event) {
    for (const sub of this.subscribers) {
      setImmediate(() => {
        try {
          sub(event);
        } catch (e) {
          logger.error(`Projection subscriber error: ${e.message}`);
        }
      });
    }
  }

  getStats() {
    return {
      totalStreams: this.streams.size,
      totalEvents: this.globalEventLog.length,
      snapshotsCount: this.snapshots.size
    };
  }
}

module.exports = {
  DomainEvent,
  EventStore
};
