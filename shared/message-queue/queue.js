/**
 * NEXUSDIST High-Reliability In-Memory Queue
 * Implements ACK/NACK semantics, in-flight lease timeouts, capacity limits, and redelivery
 */

const Message = require('./message');
const { getLogger } = require('../utils/logger');

class Queue {
  constructor(name, options = {}) {
    this.name = name;
    this.logger = getLogger(`queue:${name}`);
    this.maxCapacity = options.maxCapacity || 10000;
    this.ackTimeoutMs = options.ackTimeoutMs || 30000; // 30s to ACK before re-queuing
    this.deadLetterQueue = options.deadLetterQueue || null;

    this.messages = [];           // Waiting messages
    this.inFlight = new Map();     // messageId -> { message, timeoutTimer, dispatchedAt }
    this.consumers = [];          // Registered consumer callback functions
    this.consumerIndex = 0;

    this.metrics = {
      enqueuedTotal: 0,
      dequeuedTotal: 0,
      ackTotal: 0,
      nackTotal: 0,
      expiredTotal: 0,
      dlqTotal: 0
    };
  }

  enqueue(messageData) {
    if (this.messages.length >= this.maxCapacity) {
      this.logger.warn(`Queue '${this.name}' overflow (capacity ${this.maxCapacity})`);
      throw new Error(`Queue '${this.name}' capacity exceeded`);
    }

    const message = messageData instanceof Message ? messageData : new Message(messageData);
    message.topic = message.topic || this.name;
    this.messages.push(message);
    this.metrics.enqueuedTotal++;

    // Try immediate dispatch to waiting consumers
    this._dispatchNext();
    return message;
  }

  dequeue() {
    if (this.messages.length === 0) return null;
    const message = this.messages.shift();
    this.metrics.dequeuedTotal++;
    this._markInFlight(message);
    return message;
  }

  _markInFlight(message) {
    message.incrementDelivery();
    message.consumedAt = new Date().toISOString();

    const timeoutTimer = setTimeout(() => {
      this._handleAckTimeout(message.id);
    }, this.ackTimeoutMs);

    if (timeoutTimer.unref) timeoutTimer.unref();

    this.inFlight.set(message.id, {
      message,
      timeoutTimer,
      dispatchedAt: Date.now()
    });
  }

  ack(messageId) {
    const record = this.inFlight.get(messageId);
    if (!record) return false;

    clearTimeout(record.timeoutTimer);
    this.inFlight.delete(messageId);
    record.message.acknowledged = true;
    this.metrics.ackTotal++;
    this._dispatchNext();
    return true;
  }

  nack(messageId, requeue = true, reason = 'Consumer rejected') {
    const record = this.inFlight.get(messageId);
    if (!record) return false;

    clearTimeout(record.timeoutTimer);
    this.inFlight.delete(messageId);
    this.metrics.nackTotal++;

    const msg = record.message;

    if (requeue && !msg.hasExceededRetries()) {
      this.logger.info(`Re-queuing message ${msg.id} on queue '${this.name}' (attempt ${msg.deliveryCount}/${msg.maxRetries})`);
      this.messages.unshift(msg);
      this._dispatchNext();
    } else {
      this._routeToDLQ(msg, reason || 'Max retries exhausted / NACK without requeue');
    }

    return true;
  }

  _handleAckTimeout(messageId) {
    const record = this.inFlight.get(messageId);
    if (!record) return;

    this.inFlight.delete(messageId);
    this.metrics.expiredTotal++;
    const msg = record.message;

    this.logger.warn(`ACK timeout (${this.ackTimeoutMs}ms) for message ${msg.id} on queue '${this.name}'`);

    if (!msg.hasExceededRetries()) {
      this.messages.unshift(msg);
      this._dispatchNext();
    } else {
      this._routeToDLQ(msg, `ACK timeout after ${msg.deliveryCount} attempts`);
    }
  }

  _routeToDLQ(message, reason) {
    message.deadLetterReason = reason;
    this.metrics.dlqTotal++;
    this.logger.warn(`Message ${message.id} routed to DLQ from '${this.name}': ${reason}`);

    if (this.deadLetterQueue) {
      this.deadLetterQueue.enqueue(message);
    }
  }

  subscribe(consumerFn) {
    if (typeof consumerFn === 'function') {
      this.consumers.push(consumerFn);
      this._dispatchNext();
    }
  }

  _dispatchNext() {
    if (this.messages.length === 0 || this.consumers.length === 0) return;

    // Round robin consumer dispatch
    const consumer = this.consumers[this.consumerIndex % this.consumers.length];
    this.consumerIndex++;

    const message = this.dequeue();
    if (message) {
      setImmediate(async () => {
        try {
          await consumer(message, () => this.ack(message.id), (requeue, reason) => this.nack(message.id, requeue, reason));
        } catch (err) {
          this.logger.error(`Unhandled consumer error for message ${message.id}: ${err.message}`);
          this.nack(message.id, true, `Consumer error: ${err.message}`);
        }
      });
    }
  }

  peek(limit = 10) {
    return this.messages.slice(0, limit).map(m => m.toJSON());
  }

  getInFlightMessages() {
    const list = [];
    for (const record of this.inFlight.values()) {
      list.push({
        ...record.message.toJSON(),
        inFlightDurationMs: Date.now() - record.dispatchedAt
      });
    }
    return list;
  }

  purge() {
    const count = this.messages.length;
    this.messages = [];
    return count;
  }

  isEmpty() {
    return this.messages.length === 0;
  }

  get length() {
    return this.messages.length;
  }

  get inFlightLength() {
    return this.inFlight.size;
  }

  getSnapshot() {
    return {
      name: this.name,
      depth: this.messages.length,
      inFlightCount: this.inFlight.size,
      consumerCount: this.consumers.length,
      maxCapacity: this.maxCapacity,
      metrics: { ...this.metrics }
    };
  }
}

module.exports = Queue;
