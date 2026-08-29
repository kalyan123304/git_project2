/**
 * NEXUSDIST - AMQP 0-9-1 Channel & Broker Coordinator
 * Multiplexes virtual channels over a single connection with QoS prefetch window control,
 * unacknowledged message tracking, and Dead Letter Exchange (DLX) forwarding.
 */

'use strict';

const { AMQPExchange, ExchangeType } = require('./amqp-exchange');
const { getLogger } = require('../utils/logger');
const logger = getLogger('messaging:amqp');

class AMQPChannel {
  constructor(channelId, broker) {
    this.id = channelId;
    this.broker = broker;
    this.prefetchCount = 10;
    this.unackedMessages = new Map(); // deliveryTag -> message
    this.deliveryTagCounter = 0;
  }

  setQoS(prefetchCount) {
    this.prefetchCount = prefetchCount;
  }

  publish(exchangeName, routingKey, message, headers = {}) {
    return this.broker.publish(exchangeName, routingKey, message, headers);
  }

  ack(deliveryTag) {
    this.unackedMessages.delete(deliveryTag);
  }

  nack(deliveryTag, requeue = true) {
    const msg = this.unackedMessages.get(deliveryTag);
    if (msg) {
      this.unackedMessages.delete(deliveryTag);
      if (requeue) {
        this.broker.requeueMessage(msg);
      } else {
        this.broker.sendToDeadLetter(msg);
      }
    }
  }
}

class AMQPBroker {
  constructor() {
    this.exchanges = new Map();
    this.queues = new Map(); // queueName -> Array<Message>
    this.channels = new Map();

    this._initDefaultExchanges();
  }

  _initDefaultExchanges() {
    this.declareExchange('amq.direct', ExchangeType.DIRECT);
    this.declareExchange('amq.topic', ExchangeType.TOPIC);
    this.declareExchange('amq.fanout', ExchangeType.FANOUT);
    this.declareExchange('amq.headers', ExchangeType.HEADERS);
    this.declareExchange('dlx.exchange', ExchangeType.FANOUT);
    this.declareQueue('dlq.poison.messages');
    this.bindQueue('dlq.poison.messages', 'dlx.exchange', '');
  }

  declareExchange(name, type = ExchangeType.DIRECT) {
    if (!this.exchanges.has(name)) {
      this.exchanges.set(name, new AMQPExchange(name, type));
    }
    return this.exchanges.get(name);
  }

  declareQueue(name) {
    if (!this.queues.has(name)) {
      this.queues.set(name, []);
    }
    return this.queues.get(name);
  }

  bindQueue(queueName, exchangeName, routingKey = '') {
    const ex = this.exchanges.get(exchangeName);
    if (ex) {
      ex.bindQueue(queueName, routingKey);
    }
  }

  publish(exchangeName, routingKey, payload, headers = {}) {
    const ex = this.exchanges.get(exchangeName);
    if (!ex) throw new Error(`Exchange '${exchangeName}' not found`);

    const targetQueues = ex.route(routingKey, payload, headers);
    const msg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      exchange: exchangeName,
      routingKey,
      payload,
      headers,
      timestamp: Date.now()
    };

    for (const qName of targetQueues) {
      if (!this.queues.has(qName)) this.declareQueue(qName);
      this.queues.get(qName).push(msg);
    }

    logger.debug(`Published AMQP message to '${exchangeName}' (routed to ${targetQueues.length} queues: [${targetQueues.join(',')}])`);
    return { published: true, routedQueues: targetQueues, messageId: msg.id };
  }

  requeueMessage(msg) {
    const q = this.queues.get(msg.queueName);
    if (q) q.unshift(msg);
  }

  sendToDeadLetter(msg) {
    this.publish('dlx.exchange', 'dead.letter', msg.payload, { originalExchange: msg.exchange });
  }

  getSnapshot() {
    const queueSizes = {};
    for (const [k, v] of this.queues.entries()) {
      queueSizes[k] = v.length;
    }

    return {
      totalExchanges: this.exchanges.size,
      totalQueues: this.queues.size,
      queueDepths: queueSizes
    };
  }
}

module.exports = {
  AMQPChannel,
  AMQPBroker
};
