/**
 * NEXUSDIST Central Distributed Event Bus
 * Features event history retention, wildcard pattern subscriptions, event replay, and metrics
 */

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');
const { getEventCategory } = require('../constants/events');

class EventBus {
  constructor(options = {}) {
    this.logger = getLogger('event-bus');
    this.historyLimit = options.historyLimit || 2000;
    this.eventHistory = [];
    this.subscribers = new Map(); // subId -> { eventPattern, regex, handler }
    this.subCounter = 0;

    this.metrics = {
      totalEmitted: 0,
      totalDelivered: 0,
      eventsByType: {}
    };
  }

  _patternToRegExp(pattern) {
    if (pattern === '*' || pattern === '#') return /^.*$/;
    const escaped = pattern
      .replace(/\./g, '\\.')
      .replace(/\*/g, '[^.]+')
      .replace(/#/g, '.*');
    return new RegExp(`^${escaped}$`);
  }

  subscribe(eventPattern, handler) {
    const subId = `evt_sub_${++this.subCounter}`;
    const regex = this._patternToRegExp(eventPattern);

    this.subscribers.set(subId, {
      id: subId,
      pattern: eventPattern,
      regex,
      handler
    });

    return () => this.unsubscribe(subId);
  }

  unsubscribe(subId) {
    return this.subscribers.delete(subId);
  }

  emit(eventName, data = {}, meta = {}) {
    const eventEnvelope = {
      id: prefixedId('evt'),
      name: eventName,
      category: getEventCategory(eventName),
      data,
      timestamp: new Date().toISOString(),
      traceId: meta.traceId || null,
      spanId: meta.spanId || null,
      sourceService: meta.sourceService || 'system'
    };

    // Store in history
    this.eventHistory.push(eventEnvelope);
    if (this.eventHistory.length > this.historyLimit) {
      this.eventHistory.shift();
    }

    this.metrics.totalEmitted++;
    this.metrics.eventsByType[eventName] = (this.metrics.eventsByType[eventName] || 0) + 1;

    // Dispatch asynchronously
    for (const sub of this.subscribers.values()) {
      if (sub.regex.test(eventName)) {
        this.metrics.totalDelivered++;
        setImmediate(async () => {
          try {
            await sub.handler(eventEnvelope);
          } catch (err) {
            this.logger.error(`Error in event subscriber '${sub.pattern}' for event '${eventName}': ${err.message}`);
          }
        });
      }
    }

    return eventEnvelope;
  }

  getEvents(options = {}) {
    const {
      eventName = null,
      category = null,
      sourceService = null,
      limit = 50,
      offset = 0
    } = options;

    let filtered = this.eventHistory;

    if (eventName) {
      const regex = this._patternToRegExp(eventName);
      filtered = filtered.filter(e => regex.test(e.name));
    }

    if (category) {
      filtered = filtered.filter(e => e.category === category);
    }

    if (sourceService) {
      filtered = filtered.filter(e => e.sourceService === sourceService);
    }

    const total = filtered.length;
    const paginated = filtered.slice().reverse().slice(offset, offset + limit);

    return {
      total,
      events: paginated
    };
  }

  async replayEvent(eventId) {
    const event = this.eventHistory.find(e => e.id === eventId);
    if (!event) return null;

    this.logger.info(`Replaying event ${eventId} (${event.name})`);
    for (const sub of this.subscribers.values()) {
      if (sub.regex.test(event.name)) {
        await sub.handler({
          ...event,
          isReplay: true,
          replayedAt: new Date().toISOString()
        });
      }
    }

    return event;
  }

  clearHistory() {
    this.eventHistory = [];
  }
}

const defaultEventBus = new EventBus();

module.exports = {
  EventBus,
  eventBus: defaultEventBus
};
