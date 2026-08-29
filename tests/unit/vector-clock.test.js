/**
 * Unit Tests - Vector Clocks and Distributed Causality
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { VectorClock, LamportClock, CausalityManager } = require('../../shared/vector-clock');

describe('Vector Clock & Causality Engine Tests', () => {
  it('should initialize vector clock with own node id set to 0', () => {
    const vc = new VectorClock('node-A');
    expect(vc.get('node-A')).toBe(0);
  });

  it('should increment clock on local tick', () => {
    const vc = new VectorClock('node-A');
    vc.tick();
    expect(vc.get('node-A')).toBe(1);
    vc.tick();
    expect(vc.get('node-A')).toBe(2);
  });

  it('should correctly detect happens-before relation', () => {
    const vc1 = new VectorClock('node-A', { 'node-A': 1, 'node-B': 0 });
    const vc2 = new VectorClock('node-A', { 'node-A': 2, 'node-B': 1 });

    expect(vc1.happensBefore(vc2)).toBe(true);
    expect(vc2.happensBefore(vc1)).toBe(false);
  });

  it('should detect concurrent conflict events', () => {
    const vcA = new VectorClock('node-A', { 'node-A': 2, 'node-B': 0 });
    const vcB = new VectorClock('node-B', { 'node-A': 0, 'node-B': 2 });

    expect(vcA.isConcurrentWith(vcB)).toBe(true);
    expect(vcA.compare(vcB)).toBe(null);
  });

  it('should merge incoming clock taking element-wise maximums', () => {
    const vcA = new VectorClock('node-A', { 'node-A': 2, 'node-B': 1, 'node-C': 4 });
    const vcB = new VectorClock('node-B', { 'node-A': 1, 'node-B': 5, 'node-C': 2 });

    vcA.merge(vcB);
    expect(vcA.get('node-A')).toBe(2);
    expect(vcA.get('node-B')).toBe(5);
    expect(vcA.get('node-C')).toBe(4);
  });

  it('Lamport Clock should tick and update on receive', () => {
    const lc1 = new LamportClock('node-1');
    const lc2 = new LamportClock('node-2');

    lc1.tick();
    lc1.tick();
    const sent = lc1.send();
    expect(sent.time).toBe(3);

    lc2.receive(sent.time);
    expect(lc2.getTime()).toBe(4);
  });

  it('Causality Manager should record events with increasing clocks', () => {
    const cm = new CausalityManager('node-X');
    const e1 = cm.recordEvent('USER_REGISTERED', { user: 'alice' });
    const e2 = cm.recordEvent('PROFILE_UPDATED', { role: 'admin' });

    expect(e1.vectorClock['node-X']).toBe(1);
    expect(e2.vectorClock['node-X']).toBe(2);
    expect(cm.getHistory().length).toBe(2);
  });
});
