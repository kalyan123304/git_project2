/**
 * Unit Tests - Event Sourcing, Aggregate Root & CQRS Projections
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { AggregateRoot, EventStore, DomainEvent } = require('../../shared/event-sourcing');

class BankAccountAggregate extends AggregateRoot {
  constructor(id) {
    super(id, 'BankAccount');
    this.state = { balance: 0, owner: null };
  }

  onAccountOpened(event) {
    this.state.owner = event.data.owner;
    this.state.balance = event.data.initialDeposit || 0;
  }

  onMoneyDeposited(event) {
    this.state.balance += event.data.amount;
  }

  onMoneyWithdrawn(event) {
    this.state.balance -= event.data.amount;
  }
}

describe('Event Sourcing & CQRS Engine Tests', () => {
  it('should apply domain events and mutate state', () => {
    const account = new BankAccountAggregate('acc-101');
    account.applyChange(new DomainEvent('acc-101', 'BankAccount', 'AccountOpened', { owner: 'Alice', initialDeposit: 100 }));
    account.applyChange(new DomainEvent('acc-101', 'BankAccount', 'MoneyDeposited', { amount: 50 }));
    account.applyChange(new DomainEvent('acc-101', 'BankAccount', 'MoneyWithdrawn', { amount: 30 }));

    expect(account.version).toBe(3);
    expect(account.state.balance).toBe(120);
    expect(account.getUncommittedEvents().length).toBe(3);
  });

  it('should save and replay aggregate state from event history', async () => {
    const eventStore = new EventStore();
    const account = new BankAccountAggregate('acc-202');

    account.applyChange(new DomainEvent('acc-202', 'BankAccount', 'AccountOpened', { owner: 'Bob', initialDeposit: 500 }));
    account.applyChange(new DomainEvent('acc-202', 'BankAccount', 'MoneyDeposited', { amount: 200 }));

    await eventStore.saveAggregate(account);

    const rehydrated = await eventStore.loadAggregate(BankAccountAggregate, 'acc-202');
    expect(rehydrated.version).toBe(2);
    expect(rehydrated.state.balance).toBe(700);
    expect(rehydrated.state.owner).toBe('Bob');
  });

  it('should throw concurrency exception on optimistic lock conflict', async () => {
    const eventStore = new EventStore();
    const e1 = [new DomainEvent('acc-303', 'BankAccount', 'AccountOpened', { owner: 'Eve' })];
    await eventStore.saveEvents('acc-303', 0, e1);

    let conflictThrown = false;
    try {
      // Expecting version 0 when current is 1
      await eventStore.saveEvents('acc-303', 0, [new DomainEvent('acc-303', 'BankAccount', 'MoneyDeposited', { amount: 50 })]);
    } catch (err) {
      conflictThrown = true;
      expect(err.code).toBe('CONCURRENCY_CONFLICT');
    }

    expect(conflictThrown).toBe(true);
  });
});
