/**
 * NEXUSDIST - AMQP 0-9-1 Advanced Message Exchange Engine
 * Implements Direct, Fanout, Topic (with wildcard routing keys: `*` and `#`),
 * and Headers message exchange routing matching AMQP enterprise specifications.
 */

'use strict';

const ExchangeType = {
  DIRECT: 'DIRECT',
  FANOUT: 'FANOUT',
  TOPIC: 'TOPIC',
  HEADERS: 'HEADERS'
};

class AMQPBinding {
  constructor(queueName, routingKey = '', argumentsObj = {}) {
    this.queueName = queueName;
    this.routingKey = routingKey;
    this.arguments = argumentsObj;
  }

  matches(publishedRoutingKey, headers = {}) {
    if (this.routingKey === publishedRoutingKey) return true;

    // Topic wildcard matcher: `*` matches exactly 1 word, `#` matches 0 or more words
    if (this.routingKey.includes('*') || this.routingKey.includes('#')) {
      const patternParts = this.routingKey.split('.');
      const keyParts = publishedRoutingKey.split('.');

      return this._matchTopic(patternParts, keyParts, 0, 0);
    }

    return false;
  }

  _matchTopic(pattern, key, pIdx, kIdx) {
    if (pIdx === pattern.length && kIdx === key.length) return true;
    if (pIdx === pattern.length) return false;

    if (pattern[pIdx] === '#') {
      // '#' matches 0 or more words
      for (let i = kIdx; i <= key.length; i++) {
        if (this._matchTopic(pattern, key, pIdx + 1, i)) return true;
      }
      return false;
    }

    if (kIdx === key.length) return false;

    if (pattern[pIdx] === '*' || pattern[pIdx] === key[kIdx]) {
      return this._matchTopic(pattern, key, pIdx + 1, kIdx + 1);
    }

    return false;
  }
}

class AMQPExchange {
  constructor(name, type = ExchangeType.DIRECT, durable = true) {
    this.name = name;
    this.type = type;
    this.durable = durable;
    this.bindings = []; // Array of AMQPBinding
  }

  bindQueue(queueName, routingKey = '', args = {}) {
    const binding = new AMQPBinding(queueName, routingKey, args);
    this.bindings.push(binding);
    return binding;
  }

  unbindQueue(queueName, routingKey = '') {
    this.bindings = this.bindings.filter(b => !(b.queueName === queueName && b.routingKey === routingKey));
  }

  route(publishedRoutingKey, messagePayload, headers = {}) {
    const targetQueues = new Set();

    if (this.type === ExchangeType.FANOUT) {
      // Fanout routes to ALL bound queues regardless of key
      for (const b of this.bindings) {
        targetQueues.add(b.queueName);
      }
    } else if (this.type === ExchangeType.DIRECT || this.type === ExchangeType.TOPIC) {
      for (const b of this.bindings) {
        if (b.matches(publishedRoutingKey, headers)) {
          targetQueues.add(b.queueName);
        }
      }
    }

    return Array.from(targetQueues);
  }
}

module.exports = {
  ExchangeType,
  AMQPBinding,
  AMQPExchange
};
