/**
 * NEXUSDIST - Domain Event Sourcing Aggregate Root
 * Encapsulates domain logic, raises uncommitted domain events,
 * reconstructs state from historic event streams, and creates point-in-time snapshots.
 */

'use strict';

const { DomainEvent } = require('../cqrs/event-store');

class AggregateRoot {
  constructor(aggregateId) {
    this.id = aggregateId;
    this.version = 0;
    this.uncommittedEvents = [];
    this.handlers = new Map(); // eventType -> handlerFn
  }

  registerHandler(eventType, handlerFn) {
    this.handlers.set(eventType, handlerFn);
  }

  applyChange(event, isNew = true) {
    const handler = this.handlers.get(event.eventType);
    if (handler) {
      handler(event.payload);
    }
    if (isNew) {
      this.uncommittedEvents.push(event);
    } else {
      this.version = event.version;
    }
  }

  loadFromHistory(events = []) {
    for (const ev of events) {
      this.applyChange(ev, false);
    }
  }

  getUncommittedEvents() {
    return this.uncommittedEvents;
  }

  markChangesAsCommitted() {
    this.uncommittedEvents = [];
  }
}

class UserAccountAggregate extends AggregateRoot {
  constructor(userId) {
    super(userId);
    this.email = null;
    this.balance = 0;
    this.isActive = false;

    this.registerHandler('USER_REGISTERED', (payload) => {
      this.email = payload.email;
      this.isActive = true;
    });

    this.registerHandler('BALANCE_CREDITED', (payload) => {
      this.balance += payload.amount;
    });

    this.registerHandler('BALANCE_DEBITED', (payload) => {
      this.balance -= payload.amount;
    });
  }

  register(email) {
    const ev = new DomainEvent(this.id, 'USER_REGISTERED', { email }, this.version);
    this.applyChange(ev);
  }

  credit(amount) {
    if (amount <= 0) throw new Error('Credit amount must be positive');
    const ev = new DomainEvent(this.id, 'BALANCE_CREDITED', { amount }, this.version);
    this.applyChange(ev);
  }

  debit(amount) {
    if (this.balance < amount) throw new Error(`Insufficient funds (Current balance: ${this.balance})`);
    const ev = new DomainEvent(this.id, 'BALANCE_DEBITED', { amount }, this.version);
    this.applyChange(ev);
  }
}

module.exports = {
  AggregateRoot,
  UserAccountAggregate
};
