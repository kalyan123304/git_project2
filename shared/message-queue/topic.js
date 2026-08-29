/**
 * NEXUSDIST Pub-Sub Topic with Wildcard Pattern Matching
 * Supports routing patterns (e.g. `order.*`, `service.#`, `*.failed`)
 */

const { getLogger } = require('../utils/logger');

class Topic {
  constructor(name) {
    this.name = name;
    this.logger = getLogger(`topic:${name}`);
    this.subscribers = new Map(); // subId -> { pattern, regex, callback }
    this.subCounter = 0;
  }

  /**
   * Converts AMQP-style routing patterns (* matches single word, # matches zero or more words) into RegExp
   */
  _patternToRegExp(pattern) {
    if (pattern === '#' || pattern === '*') {
      return /^.*$/;
    }
    const escaped = pattern
      .replace(/\./g, '\\.')
      .replace(/\*/g, '[^.]+')
      .replace(/#/g, '.*');
    return new RegExp(`^${escaped}$`);
  }

  subscribe(pattern, callback) {
    const subId = `sub_${++this.subCounter}`;
    const regex = this._patternToRegExp(pattern);

    this.subscribers.set(subId, {
      id: subId,
      pattern,
      regex,
      callback
    });

    return () => this.unsubscribe(subId);
  }

  unsubscribe(subId) {
    return this.subscribers.delete(subId);
  }

  publish(routingKey, message) {
    let matchedCount = 0;
    for (const sub of this.subscribers.values()) {
      if (sub.regex.test(routingKey)) {
        matchedCount++;
        setImmediate(async () => {
          try {
            await sub.callback(message, routingKey);
          } catch (err) {
            this.logger.error(`Error in topic subscriber '${sub.pattern}' for key '${routingKey}': ${err.message}`);
          }
        });
      }
    }
    return matchedCount;
  }

  get subscriberCount() {
    return this.subscribers.size;
  }
}

module.exports = Topic;
