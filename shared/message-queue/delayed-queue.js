/**
 * NEXUSDIST Delayed & Scheduled Message Queue
 * Delays message delivery until target execution timestamp
 */

const Message = require('./message');
const { getLogger } = require('../utils/logger');

class DelayedQueue {
  constructor(name, targetQueue, options = {}) {
    this.name = name;
    this.targetQueue = targetQueue;
    this.logger = getLogger(`delayed-queue:${name}`);
    this.checkIntervalMs = options.checkIntervalMs || 500;
    this.delayedMessages = []; // Sorted by executeAt

    this.timer = setInterval(() => this._processDueMessages(), this.checkIntervalMs);
    if (this.timer.unref) this.timer.unref();
  }

  schedule(messageData, delayMs) {
    const message = messageData instanceof Message ? messageData : new Message(messageData);
    const executeAt = Date.now() + delayMs;
    message.delayUntil = new Date(executeAt).toISOString();

    this.delayedMessages.push({
      message,
      executeAt
    });

    // Sort ascending by executeAt
    this.delayedMessages.sort((a, b) => a.executeAt - b.executeAt);
    this.logger.debug(`Scheduled message ${message.id} to run in ${delayMs}ms`);
    return message;
  }

  _processDueMessages() {
    const now = Date.now();
    while (this.delayedMessages.length > 0 && this.delayedMessages[0].executeAt <= now) {
      const item = this.delayedMessages.shift();
      try {
        this.targetQueue.enqueue(item.message);
        this.logger.debug(`Released delayed message ${item.message.id} to queue '${this.targetQueue.name}'`);
      } catch (err) {
        this.logger.error(`Failed to release delayed message: ${err.message}`);
      }
    }
  }

  get length() {
    return this.delayedMessages.length;
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

module.exports = DelayedQueue;
