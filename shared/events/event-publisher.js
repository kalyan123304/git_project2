/**
 * NEXUSDIST Event Publisher & Subscriber Utilities
 */

const { eventBus } = require('./event-bus');
const Validator = require('../utils/validator');
const { EventSchemas } = require('./event-schemas');

class EventPublisher {
  constructor(serviceName) {
    this.serviceName = serviceName;
  }

  publish(eventName, data = {}, traceContext = null) {
    // Validate schema if schema exists
    if (EventSchemas[eventName]) {
      try {
        Validator.validate(data, EventSchemas[eventName]);
      } catch (err) {
        // Schema mismatch log
      }
    }

    const meta = {
      sourceService: this.serviceName,
      traceId: traceContext?.traceId || null,
      spanId: traceContext?.spanId || null
    };

    return eventBus.emit(eventName, data, meta);
  }
}

class EventSubscriber {
  constructor(consumerName) {
    this.consumerName = consumerName;
    this.processedEvents = new Set();
    this.maxIdempotencyCache = 2000;
  }

  subscribe(pattern, handler, options = { idempotent: true }) {
    return eventBus.subscribe(pattern, async (event) => {
      if (options.idempotent && this.processedEvents.has(event.id)) {
        return; // Skip already processed event
      }

      await handler(event);

      if (options.idempotent) {
        this.processedEvents.add(event.id);
        if (this.processedEvents.size > this.maxIdempotencyCache) {
          const firstKey = this.processedEvents.values().next().value;
          this.processedEvents.delete(firstKey);
        }
      }
    });
  }
}

module.exports = {
  EventPublisher,
  EventSubscriber
};
