/**
 * NEXUSDIST Central Message Broker
 * Coordinates Point-to-Point Queues, Topics, Dead-Letter Queues, and Delayed Queues
 */

const Queue = require('./queue');
const DeadLetterQueue = require('./dead-letter-queue');
const DelayedQueue = require('./delayed-queue');
const PriorityQueue = require('./priority-queue');
const Topic = require('./topic');
const Message = require('./message');
const { getLogger } = require('../utils/logger');

class MessageBroker {
  constructor() {
    this.logger = getLogger('message-broker');
    this.queues = new Map();
    this.topics = new Map();
    this.dlqs = new Map();
    this.delayedQueues = new Map();
    this.priorityQueues = new Map();

    // Default global Dead Letter Queue
    this.defaultDLQ = this.getDLQ('system.dlq');

    this.metrics = {
      totalPublished: 0,
      totalDelivered: 0,
      totalAcked: 0,
      totalNacked: 0
    };
  }

  getQueue(name, options = {}) {
    if (!this.queues.has(name)) {
      const queue = new Queue(name, {
        deadLetterQueue: this.defaultDLQ,
        ...options
      });
      this.queues.set(name, queue);
      this.logger.debug(`Initialized queue: ${name}`);
    }
    return this.queues.get(name);
  }

  getTopic(name) {
    if (!this.topics.has(name)) {
      const topic = new Topic(name);
      this.topics.set(name, topic);
      this.logger.debug(`Initialized topic: ${name}`);
    }
    return this.topics.get(name);
  }

  getDLQ(name = 'system.dlq') {
    if (!this.dlqs.has(name)) {
      const dlq = new DeadLetterQueue(name);
      this.dlqs.set(name, dlq);
      this.logger.debug(`Initialized DLQ: ${name}`);
    }
    return this.dlqs.get(name);
  }

  getDelayedQueue(name, targetQueueName) {
    if (!this.delayedQueues.has(name)) {
      const targetQueue = this.getQueue(targetQueueName);
      const delayed = new DelayedQueue(name, targetQueue);
      this.delayedQueues.set(name, delayed);
      this.logger.debug(`Initialized delayed queue: ${name} -> ${targetQueueName}`);
    }
    return this.delayedQueues.get(name);
  }

  getPriorityQueue(name = 'tasks.priority') {
    if (!this.priorityQueues.has(name)) {
      const pq = new PriorityQueue(name);
      this.priorityQueues.set(name, pq);
      this.logger.debug(`Initialized priority queue: ${name}`);
    }
    return this.priorityQueues.get(name);
  }

  publishToQueue(queueName, payload, options = {}) {
    const queue = this.getQueue(queueName);
    const message = new Message({
      topic: queueName,
      payload,
      ...options
    });
    const result = queue.enqueue(message);
    this.metrics.totalPublished++;
    return result;
  }

  publishToTopic(topicName, routingKey, payload, options = {}) {
    const topic = this.getTopic(topicName);
    const message = new Message({
      topic: topicName,
      routingKey,
      payload,
      ...options
    });
    const count = topic.publish(routingKey, message);
    this.metrics.totalPublished++;
    return { message, matchedSubscribers: count };
  }

  subscribeToQueue(queueName, consumerFn) {
    const queue = this.getQueue(queueName);
    queue.subscribe(consumerFn);
  }

  subscribeToTopic(topicName, pattern, consumerFn) {
    const topic = this.getTopic(topicName);
    return topic.subscribe(pattern, consumerFn);
  }

  getBrokerOverview() {
    const queuesOverview = {};
    for (const [name, q] of this.queues.entries()) {
      queuesOverview[name] = q.getSnapshot();
    }

    const topicsOverview = {};
    for (const [name, t] of this.topics.entries()) {
      topicsOverview[name] = {
        name,
        subscriberCount: t.subscriberCount
      };
    }

    const dlqOverview = {};
    for (const [name, dlq] of this.dlqs.entries()) {
      dlqOverview[name] = dlq.getSnapshot();
    }

    const priorityOverview = {};
    for (const [name, pq] of this.priorityQueues.entries()) {
      priorityOverview[name] = {
        name,
        depth: pq.length
      };
    }

    return {
      queues: queuesOverview,
      topics: topicsOverview,
      dlqs: dlqOverview,
      priorityQueues: priorityOverview,
      metrics: { ...this.metrics }
    };
  }
}

const defaultBroker = new MessageBroker();

module.exports = {
  MessageBroker,
  messageBroker: defaultBroker
};
