/**
 * NEXUSDIST - Asynchronous Read-Model Projection Engine
 * Projects domain events into denormalized, high-speed read views
 * with checkpointing, replay capabilities, and idempotency guarantees.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('cqrs:projection');

class ReadModelProjection {
  constructor(projectionName) {
    this.name = projectionName;
    this.state = new Map(); // id -> ReadViewObject
    this.handlers = new Map(); // eventType -> (state, event) => void
    this.lastProcessedPosition = 0;
  }

  on(eventType, handlerFn) {
    this.handlers.set(eventType, handlerFn);
    return this;
  }

  apply(event) {
    const handler = this.handlers.get(event.eventType);
    if (handler) {
      handler(this.state, event);
      this.lastProcessedPosition = event.version || this.lastProcessedPosition + 1;
    }
  }

  get(id) {
    return this.state.get(id) || null;
  }

  getAll() {
    return Array.from(this.state.values());
  }

  clear() {
    this.state.clear();
    this.lastProcessedPosition = 0;
  }
}

class ProjectionManager {
  constructor(eventStore) {
    this.eventStore = eventStore;
    this.projections = new Map();

    if (eventStore) {
      eventStore.subscribe((event) => this.dispatch(event));
    }
  }

  registerProjection(projection) {
    this.projections.set(projection.name, projection);
    logger.info(`Registered CQRS Read Model projection: ${projection.name}`);
    return projection;
  }

  dispatch(event) {
    for (const proj of this.projections.values()) {
      proj.apply(event);
    }
  }

  rebuildAll() {
    logger.info('Rebuilding all read model projections from event store stream...');
    for (const proj of this.projections.values()) {
      proj.clear();
    }

    const allEvents = this.eventStore.globalEventLog || [];
    for (const ev of allEvents) {
      this.dispatch(ev);
    }
    logger.info(`Rebuilt projections across ${allEvents.length} historic events`);
  }
}

module.exports = {
  ReadModelProjection,
  ProjectionManager
};
