/**
 * NEXUSDIST - Event Sourcing and CQRS Engine
 * Implements Event Store, Immutable Append-Only Log, Snapshot Strategy,
 * Aggregate Root base class, and Event Projection Stream Replayer.
 */

'use strict';

const EventEmitter = require('events');
const crypto = require('crypto');

class DomainEvent {
  constructor(aggregateId, aggregateType, eventType, data = {}, metadata = {}) {
    this.eventId = `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    this.aggregateId = aggregateId;
    this.aggregateType = aggregateType;
    this.eventType = eventType;
    this.version = 0;
    this.timestamp = Date.now();
    this.data = data;
    this.metadata = Object.assign({
      correlationId: `corr_${crypto.randomBytes(4).toString('hex')}`,
      causationId: null,
      userId: 'system'
    }, metadata);
  }
}

class AggregateRoot {
  constructor(id, type = 'GenericAggregate') {
    this.id = id;
    this.type = type;
    this.version = 0;
    this.uncommittedEvents = [];
    this.state = {};
  }

  applyChange(event, isNew = true) {
    this._mutate(event);
    if (isNew) {
      this.version += 1;
      event.version = this.version;
      this.uncommittedEvents.push(event);
    } else {
      this.version = event.version;
    }
  }

  _mutate(event) {
    const handler = this[`on${event.eventType}`] || this.onEvent;
    if (typeof handler === 'function') {
      handler.call(this, event);
    } else {
      this.state = Object.assign({}, this.state, event.data);
    }
  }

  loadFromHistory(history = []) {
    for (const event of history) {
      this.applyChange(event, false);
    }
    return this;
  }

  getUncommittedEvents() {
    return [...this.uncommittedEvents];
  }

  markChangesAsCommitted() {
    this.uncommittedEvents = [];
  }

  createSnapshot() {
    return {
      aggregateId: this.id,
      aggregateType: this.type,
      version: this.version,
      timestamp: Date.now(),
      state: JSON.parse(JSON.stringify(this.state))
    };
  }

  restoreSnapshot(snapshot) {
    this.id = snapshot.aggregateId;
    this.type = snapshot.aggregateType;
    this.version = snapshot.version;
    this.state = JSON.parse(JSON.stringify(snapshot.state));
    return this;
  }
}

class EventStore extends EventEmitter {
  constructor(options = {}) {
    super();
    this.events = []; // Global ordered append log
    this.streams = new Map(); // aggregateId -> Array<DomainEvent>
    this.snapshots = new Map(); // aggregateId -> Snapshot
    this.snapshotInterval = options.snapshotInterval || 10;
  }

  async saveEvents(aggregateId, expectedVersion, events) {
    if (!Array.isArray(events) || events.length === 0) return [];

    const stream = this.streams.get(aggregateId) || [];
    const currentVersion = stream.length > 0 ? stream[stream.length - 1].version : 0;

    // Optimistic Concurrency Control
    if (expectedVersion !== -1 && currentVersion !== expectedVersion) {
      const err = new Error(`Concurrency violation on stream ${aggregateId}: expected version ${expectedVersion} but found ${currentVersion}`);
      err.code = 'CONCURRENCY_CONFLICT';
      throw err;
    }

    let version = currentVersion;
    const saved = [];

    for (const evt of events) {
      version += 1;
      evt.version = version;
      evt.globalSequence = this.events.length + 1;

      this.events.push(evt);
      stream.push(evt);
      saved.push(evt);

      this.emit('event_appended', evt);
      this.emit(`stream:${aggregateId}`, evt);
      this.emit(`type:${evt.eventType}`, evt);
    }

    this.streams.set(aggregateId, stream);
    return saved;
  }

  getEventsForAggregate(aggregateId, fromVersion = 0) {
    const stream = this.streams.get(aggregateId) || [];
    return stream.filter(e => e.version > fromVersion);
  }

  getAllEvents(fromGlobalSeq = 0, limit = 1000) {
    return this.events.slice(fromGlobalSeq, fromGlobalSeq + limit);
  }

  saveSnapshot(aggregateId, snapshot) {
    this.snapshots.set(aggregateId, snapshot);
    this.emit('snapshot_saved', snapshot);
  }

  getSnapshot(aggregateId) {
    return this.snapshots.get(aggregateId) || null;
  }

  async loadAggregate(aggregateClass, aggregateId) {
    const aggregate = new aggregateClass(aggregateId);
    const snapshot = this.getSnapshot(aggregateId);

    let fromVersion = 0;
    if (snapshot) {
      aggregate.restoreSnapshot(snapshot);
      fromVersion = snapshot.version;
    }

    const events = this.getEventsForAggregate(aggregateId, fromVersion);
    aggregate.loadFromHistory(events);
    return aggregate;
  }

  async saveAggregate(aggregate) {
    const uncommitted = aggregate.getUncommittedEvents();
    if (uncommitted.length === 0) return [];

    const expectedVersion = aggregate.version - uncommitted.length;
    const saved = await this.saveEvents(aggregate.id, expectedVersion, uncommitted);
    aggregate.markChangesAsCommitted();

    if (aggregate.version % this.snapshotInterval === 0) {
      this.saveSnapshot(aggregate.id, aggregate.createSnapshot());
    }

    return saved;
  }
}

class ProjectionManager {
  constructor(eventStore) {
    this.eventStore = eventStore;
    this.projections = new Map();
    this.subscriptions = [];

    this.eventStore.on('event_appended', (event) => {
      this._dispatchToProjections(event);
    });
  }

  registerProjection(name, projection) {
    this.projections.set(name, projection);
    if (typeof projection.init === 'function') {
      projection.init();
    }
  }

  getProjection(name) {
    return this.projections.get(name);
  }

  _dispatchToProjections(event) {
    for (const [name, proj] of this.projections.entries()) {
      try {
        const handler = proj[`on${event.eventType}`] || proj.handleEvent;
        if (typeof handler === 'function') {
          handler.call(proj, event);
        }
      } catch (err) {
        console.error(`Error projecting event ${event.eventType} in projection ${name}:`, err.message);
      }
    }
  }

  async replayAll() {
    for (const [name, proj] of this.projections.entries()) {
      if (typeof proj.reset === 'function') {
        proj.reset();
      }
    }
    const all = this.eventStore.getAllEvents(0, 100000);
    for (const evt of all) {
      this._dispatchToProjections(evt);
    }
  }
}

module.exports = {
  DomainEvent,
  AggregateRoot,
  EventStore,
  ProjectionManager
};
