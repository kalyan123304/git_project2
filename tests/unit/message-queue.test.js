/**
 * Unit Tests - Message Queue, Priority Queue & DLQ
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const PriorityQueue = require('../../shared/message-queue/priority-queue');
const DeadLetterQueue = require('../../shared/message-queue/dead-letter-queue');
const Queue = require('../../shared/message-queue/queue');

describe('Message Broker & Priority Queue Tests', () => {
  it('PriorityQueue should dequeue highest priority items first', () => {
    const pq = new PriorityQueue();

    pq.enqueue({ id: 'task-low', priority: 'LOW', payload: 'data_low' });
    pq.enqueue({ id: 'task-critical', priority: 'CRITICAL', payload: 'data_crit' });
    pq.enqueue({ id: 'task-high', priority: 'HIGH', payload: 'data_high' });
    pq.enqueue({ id: 'task-normal', priority: 'NORMAL', payload: 'data_norm' });

    expect(pq.dequeue().id).toBe('task-critical');
    expect(pq.dequeue().id).toBe('task-high');
    expect(pq.dequeue().id).toBe('task-normal');
    expect(pq.dequeue().id).toBe('task-low');
  });

  it('DeadLetterQueue should store poisoned messages and allow inspection', () => {
    const dlq = new DeadLetterQueue('system.dlq');

    dlq.enqueue({ id: 'bad-msg-1', deadLetterReason: 'Max retries exhausted (5/5)' });
    dlq.enqueue({ id: 'bad-msg-2', deadLetterReason: 'Schema validation parse error' });

    expect(dlq.length).toBe(2);
    const data = dlq.getAll();
    expect(data.messages[0].reason).toContain('Max retries');

    const msg = dlq.getMessage('bad-msg-1');
    expect(msg.message.id).toBe('bad-msg-1');
  });

  it('Standard Queue should enqueue and dequeue in FIFO order', () => {
    const q = new Queue('test.fifo');
    q.enqueue({ item: 'first' });
    q.enqueue({ item: 'second' });
    q.enqueue({ item: 'third' });

    expect(q.dequeue().payload.item).toBe('first');
    expect(q.dequeue().payload.item).toBe('second');
    expect(q.dequeue().payload.item).toBe('third');
    expect(q.isEmpty()).toBe(true);
  });
});
