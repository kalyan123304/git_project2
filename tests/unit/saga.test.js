/**
 * Unit Tests - Saga Distributed Transaction Orchestrator
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const SagaOrchestrator = require('../../shared/saga/saga-orchestrator');
const SagaStep = require('../../shared/saga/saga-step');

describe('Saga Orchestrator & Compensation Tests', () => {
  it('should successfully execute all forward steps of a saga', async () => {
    const saga = new SagaOrchestrator('OrderPlacementSaga');

    let inventoryReserved = false;
    let paymentProcessed = false;

    saga.addStep(new SagaStep('ReserveInventory', {
      forward: async () => { inventoryReserved = true; return { reserved: true }; },
      compensate: async () => { inventoryReserved = false; }
    }));

    saga.addStep(new SagaStep('ProcessPayment', {
      forward: async () => { paymentProcessed = true; return { txId: 'pay_99' }; },
      compensate: async () => { paymentProcessed = false; }
    }));

    const result = await saga.execute({ orderId: 'ord_1' });

    expect(result.state).toBe('COMPLETED');
    expect(inventoryReserved).toBe(true);
    expect(paymentProcessed).toBe(true);
  });

  it('should rollback and execute compensating steps in reverse order on failure', async () => {
    const saga = new SagaOrchestrator('BookingSaga');

    const executionLog = [];

    saga.addStep(new SagaStep('BookFlight', {
      forward: async () => { executionLog.push('DO_FLIGHT'); return { seat: '12A' }; },
      compensate: async () => { executionLog.push('UNDO_FLIGHT'); }
    }));

    saga.addStep(new SagaStep('BookHotel', {
      forward: async () => { executionLog.push('DO_HOTEL'); return { room: '302' }; },
      compensate: async () => { executionLog.push('UNDO_HOTEL'); }
    }));

    saga.addStep(new SagaStep('ChargeCard', {
      forward: async () => { throw new Error('Insufficient credit balance'); },
      compensate: async () => { executionLog.push('UNDO_CARD'); }
    }));

    let failed = false;
    try {
      await saga.execute({ tripId: 'trip_55' });
    } catch (err) {
      failed = true;
    }

    expect(failed).toBe(true);
    expect(executionLog).toEqual(['DO_FLIGHT', 'DO_HOTEL', 'UNDO_HOTEL', 'UNDO_FLIGHT']);
  });
});
