/**
 * NEXUSDIST Message Queue Envelope
 * Encapsulates message payload, headers, W3C trace context, routing keys, and retry metadata
 */

const { prefixedId } = require('../utils/id-generator');

class Message {
  constructor(options = {}) {
    this.id = options.id || prefixedId('msg');
    this.topic = options.topic || 'default';
    this.routingKey = options.routingKey || '';
    if (options.payload !== undefined) {
      this.payload = options.payload;
    } else if (options.headers !== undefined || options.topic !== undefined || options.id !== undefined) {
      this.payload = {};
    } else {
      this.payload = options;
    }
    this.headers = options.headers || {};

    // Distributed Tracing
    this.traceId = options.traceId || this.headers['x-trace-id'] || null;
    this.spanId = options.spanId || this.headers['x-span-id'] || null;
    this.correlationId = options.correlationId || this.headers['x-correlation-id'] || this.id;

    // Delivery and Retry Metadata
    this.timestamp = options.timestamp || new Date().toISOString();
    this.deliveryCount = options.deliveryCount || 0;
    this.maxRetries = options.maxRetries !== undefined ? options.maxRetries : 3;
    this.priority = options.priority || 0;
    this.delayUntil = options.delayUntil || null;
    this.acknowledged = false;
    this.deadLetterReason = null;
    this.consumedAt = null;
  }

  incrementDelivery() {
    this.deliveryCount++;
    return this.deliveryCount;
  }

  hasExceededRetries() {
    return this.deliveryCount > this.maxRetries;
  }

  toJSON() {
    return {
      id: this.id,
      topic: this.topic,
      routingKey: this.routingKey,
      payload: this.payload,
      headers: this.headers,
      traceId: this.traceId,
      spanId: this.spanId,
      correlationId: this.correlationId,
      timestamp: this.timestamp,
      deliveryCount: this.deliveryCount,
      maxRetries: this.maxRetries,
      priority: this.priority,
      delayUntil: this.delayUntil,
      acknowledged: this.acknowledged,
      deadLetterReason: this.deadLetterReason,
      consumedAt: this.consumedAt
    };
  }
}

module.exports = Message;
