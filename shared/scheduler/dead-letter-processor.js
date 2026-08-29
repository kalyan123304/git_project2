/**
 * NEXUSDIST - Dead Letter Queue (DLQ) Triage & Replay Processor
 * Analyzes poison pill error patterns, aggregates recurring failure stack traces,
 * quarantines unrecoverable payloads, and supports automated batch replaying.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('messaging:dlq');

class DeadLetterProcessor {
  constructor() {
    this.quarantinedMessages = new Map(); // messageId -> { message, error, failureCount, firstSeen, lastSeen }
    this.replayedCount = 0;
  }

  captureFailure(message, errorReason = 'Unknown failure') {
    const msgId = message.id || `msg_${Date.now()}`;
    const existing = this.quarantinedMessages.get(msgId);

    if (existing) {
      existing.failureCount++;
      existing.lastSeen = Date.now();
      existing.error = errorReason;
      logger.warn(`DLQ: Poison message ${msgId} failed again (attempt ${existing.failureCount}): ${errorReason}`);
    } else {
      this.quarantinedMessages.set(msgId, {
        message,
        error: errorReason,
        failureCount: 1,
        firstSeen: Date.now(),
        lastSeen: Date.now()
      });
      logger.critical(`DLQ: Captured new poison message ${msgId} to quarantine: ${errorReason}`);
    }
  }

  /**
   * Replay message back to original queue
   */
  async replayMessage(messageId, targetBroker) {
    const item = this.quarantinedMessages.get(messageId);
    if (!item) throw new Error(`Message ${messageId} not found in DLQ`);

    // Remove from DLQ quarantine
    this.quarantinedMessages.delete(messageId);
    this.replayedCount++;

    // Republish to original queue or exchange
    targetBroker.publish(item.message.exchange || 'amq.direct', item.message.routingKey || '', item.message.payload, {
      'x-replayed-from-dlq': 'true',
      'x-previous-error': item.error
    });

    logger.info(`DLQ: Successfully replayed message ${messageId} back to exchange`);
    return { replayed: true, messageId };
  }

  getSnapshot() {
    return {
      quarantinedCount: this.quarantinedMessages.size,
      totalReplayed: this.replayedCount,
      messages: Array.from(this.quarantinedMessages.values()).map(i => ({
        id: i.message.id,
        error: i.error,
        failureCount: i.failureCount,
        lastSeen: new Date(i.lastSeen).toISOString()
      }))
    };
  }
}

module.exports = DeadLetterProcessor;
