/**
 * NEXUSDIST Saga Transaction State Model
 */

const { prefixedId } = require('../utils/id-generator');

const SagaState = Object.freeze({
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  COMPENSATING: 'COMPENSATING',
  COMPENSATED: 'COMPENSATED',
  FAILED: 'FAILED'
});

class SagaTransaction {
  constructor(sagaName, payload = {}) {
    this.id = prefixedId('saga');
    this.sagaName = sagaName;
    this.payload = { ...payload };
    this.state = SagaState.PENDING;
    this.stepResults = {};
    this.executedSteps = [];
    this.compensatedSteps = [];
    this.error = null;

    this.createdAt = new Date().toISOString();
    this.startedAt = null;
    this.completedAt = null;
    this.durationMs = 0;
  }

  toJSON() {
    return {
      id: this.id,
      sagaName: this.sagaName,
      payload: this.payload,
      state: this.state,
      stepResults: this.stepResults,
      executedSteps: this.executedSteps,
      compensatedSteps: this.compensatedSteps,
      error: this.error,
      createdAt: this.createdAt,
      startedAt: this.startedAt,
      completedAt: this.completedAt,
      durationMs: this.durationMs
    };
  }
}

module.exports = {
  SagaTransaction,
  SagaState
};
