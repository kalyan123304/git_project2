/**
 * NEXUSDIST Dead Letter Queue (DLQ)
 * Captures failed/unprocessed messages, enables forensic inspection, replay, and purge
 */

const { getLogger } = require('../utils/logger');

class DeadLetterQueue {
  constructor(name = 'system.dlq', options = {}) {
    this.name = name;
    this.logger = getLogger(`dlq:${name}`);
    this.maxCapacity = options.maxCapacity || 5000;
    this.messages = [];
  }

  enqueue(message) {
    if (this.messages.length >= this.maxCapacity) {
      this.messages.shift(); // Evict oldest dead-letter message
    }

    const dlqRecord = {
      message: message.toJSON ? message.toJSON() : message,
      deadLetteredAt: new Date().toISOString(),
      reason: message.deadLetterReason || 'Unknown failure'
    };

    this.messages.push(dlqRecord);
    this.logger.warn(`Message dead-lettered: ${message.id} (Reason: ${dlqRecord.reason})`);
    return dlqRecord;
  }

  getAll(limit = 50, offset = 0) {
    return {
      total: this.messages.length,
      messages: this.messages.slice(offset, offset + limit)
    };
  }

  getMessage(messageId) {
    return this.messages.find(m => m.message.id === messageId) || null;
  }

  requeue(messageId, targetQueue) {
    const idx = this.messages.findIndex(m => m.message.id === messageId);
    if (idx === -1) return false;

    const record = this.messages.splice(idx, 1)[0];
    const msgData = {
      ...record.message,
      deliveryCount: 0,
      acknowledged: false,
      deadLetterReason: null
    };

    targetQueue.enqueue(msgData);
    this.logger.info(`Requeued message ${messageId} to '${targetQueue.name}'`);
    return true;
  }

  purge() {
    const count = this.messages.length;
    this.messages = [];
    this.logger.info(`Purged ${count} messages from DLQ '${this.name}'`);
    return count;
  }

  get length() {
    return this.messages.length;
  }

  getSnapshot() {
    return {
      name: this.name,
      depth: this.messages.length,
      maxCapacity: this.maxCapacity
    };
  }
}

module.exports = DeadLetterQueue;
