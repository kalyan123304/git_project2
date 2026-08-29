/**
 * NEXUSDIST Message Queue Module Aggregator
 */

const Message = require('./message');
const Queue = require('./queue');
const DeadLetterQueue = require('./dead-letter-queue');
const DelayedQueue = require('./delayed-queue');
const PriorityQueue = require('./priority-queue');
const Topic = require('./topic');
const { MessageBroker, messageBroker } = require('./message-broker');

module.exports = {
  Message,
  Queue,
  DeadLetterQueue,
  DelayedQueue,
  PriorityQueue,
  Topic,
  MessageBroker,
  messageBroker
};
