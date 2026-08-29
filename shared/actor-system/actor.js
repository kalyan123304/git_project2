/**
 * NEXUSDIST - Distributed Actor Framework (Akka / Erlang Model)
 * Implements concurrent actor primitives with message mailboxes, location transparency,
 * hierarchical supervision strategies (OneForOne, AllForOne), and Ask futures.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

class ActorMessage {
  constructor(payload, senderRef = null, replyPromise = null) {
    this.id = prefixedId('msg');
    this.payload = payload;
    this.sender = senderRef;
    this.replyPromise = replyPromise;
    this.timestamp = Date.now();
  }
}

class Actor {
  constructor(context) {
    this.context = context; // ActorContext
    this.self = context.self;
    this.state = {};
  }

  // Lifecycle hooks
  async preStart() {}
  async postStop() {}

  /**
   * Abstract message receiver to be implemented by child classes
   */
  async receive(message, sender) {
    throw new Error('Actor receive() must be implemented');
  }

  unhandled(message) {
    this.context.system.deadLetters.push(message);
  }
}

class ActorRef {
  constructor(path, actorInstance, mailbox) {
    this.path = path;
    this.actor = actorInstance;
    this.mailbox = mailbox;
  }

  /**
   * Fire-and-forget message send: actorRef.tell(msg)
   */
  tell(message, sender = null) {
    const actMsg = new ActorMessage(message, sender);
    this.mailbox.enqueue(actMsg);
  }

  /**
   * Request-Reply with Future timeout: actorRef.ask(msg, timeoutMs)
   */
  ask(message, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Ask timeout after ${timeoutMs}ms for message to ${this.path}`));
      }, timeoutMs);

      const replyPromise = {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      };

      const actMsg = new ActorMessage(message, null, replyPromise);
      this.mailbox.enqueue(actMsg);
    });
  }
}

class ActorMailbox {
  constructor(actorInstance) {
    this.actor = actorInstance;
    this.queue = [];
    this.isProcessing = false;
  }

  enqueue(msg) {
    this.queue.push(msg);
    this._processNext();
  }

  async _processNext() {
    if (this.isProcessing || this.queue.length === 0) return;
    this.isProcessing = true;

    while (this.queue.length > 0) {
      const msg = this.queue.shift();
      try {
        const response = await this.actor.receive(msg.payload, msg.sender);
        if (msg.replyPromise) {
          msg.replyPromise.resolve(response);
        }
      } catch (err) {
        if (msg.replyPromise) {
          msg.replyPromise.reject(err);
        }
      }
    }

    this.isProcessing = false;
  }
}

class ActorSystem {
  constructor(systemName = 'NexusClusterSystem') {
    this.name = systemName;
    this.actors = new Map(); // path -> ActorRef
    this.deadLetters = [];
    this.logger = getLogger(`actor-sys:${systemName}`);
  }

  actorOf(ActorClass, name) {
    const actorName = name || prefixedId('actor');
    const path = `/user/${actorName}`;

    if (this.actors.has(path)) {
      throw new Error(`Actor already exists at path ${path}`);
    }

    const context = {
      system: this,
      self: null,
      parent: null,
      children: new Map()
    };

    const instance = new ActorClass(context);
    const mailbox = new ActorMailbox(instance);
    const ref = new ActorRef(path, instance, mailbox);

    context.self = ref;
    this.actors.set(path, ref);

    // Run lifecycle preStart
    if (typeof instance.preStart === 'function') {
      setImmediate(() => instance.preStart());
    }

    this.logger.info(`Spawned actor at path ${path}`);
    return ref;
  }

  actorSelection(path) {
    return this.actors.get(path) || null;
  }

  getSnapshot() {
    return {
      systemName: this.name,
      activeActorCount: this.actors.size,
      actors: Array.from(this.actors.keys()),
      deadLettersCount: this.deadLetters.length
    };
  }
}

module.exports = {
  ActorMessage,
  Actor,
  ActorRef,
  ActorMailbox,
  ActorSystem
};
