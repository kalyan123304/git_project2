/**
 * NEXUSDIST Distributed Saga Orchestration Engine
 * Coordinates multi-service distributed transactions with automated compensation rollbacks
 */

const { SagaTransaction, SagaState } = require('./saga-transaction');
const SagaStep = require('./saga-step');
const { sagaLog } = require('./saga-log');
const { getLogger } = require('../utils/logger');
const TimeUtils = require('../utils/time');
const { TimeoutUtils } = require('../resilience/timeout');

class SagaOrchestrator {
  constructor(sagaName) {
    this.sagaName = sagaName;
    this.logger = getLogger(`saga:${sagaName}`);
    this.steps = [];
  }

  addStep(name, options) {
    let step;
    if (name instanceof SagaStep) {
      step = name;
    } else if (typeof name === 'object' && name !== null && name.name) {
      step = new SagaStep(name.name, name);
    } else {
      step = options instanceof SagaStep ? options : new SagaStep(name, options);
    }
    this.steps.push(step);
    return this;
  }

  async execute(payload = {}) {
    const tx = new SagaTransaction(this.sagaName, payload);
    tx.startedAt = new Date().toISOString();
    tx.state = SagaState.RUNNING;
    sagaLog.save(tx);

    const timer = TimeUtils.startTimer();
    this.logger.info(`Starting Saga Transaction ${tx.id} for '${this.sagaName}' (${this.steps.length} steps)`);

    const context = {
      sagaId: tx.id,
      sagaName: this.sagaName,
      payload: tx.payload,
      stepResults: tx.stepResults
    };

    let failedStepIndex = -1;

    // 1. Forward Execution Phase
    for (let i = 0; i < this.steps.length; i++) {
      const step = this.steps[i];
      this.logger.debug(`Executing forward step [${i + 1}/${this.steps.length}]: ${step.name}`);

      try {
        const stepResult = await TimeoutUtils.withTimeout(
          () => step.executeForward(context),
          step.timeoutMs,
          `Step '${step.name}' timed out after ${step.timeoutMs}ms`
        );

        tx.stepResults[step.name] = stepResult;
        tx.executedSteps.push({
          name: step.name,
          status: 'SUCCESS',
          result: stepResult,
          timestamp: new Date().toISOString()
        });
        sagaLog.save(tx);
      } catch (err) {
        this.logger.error(`Forward step '${step.name}' failed in saga ${tx.id}: ${err.message}`);
        failedStepIndex = i;
        tx.error = {
          failedStep: step.name,
          message: err.message,
          stack: err.stack
        };
        tx.executedSteps.push({
          name: step.name,
          status: 'FAILED',
          error: err.message,
          timestamp: new Date().toISOString()
        });
        break;
      }
    }

    // 2. Evaluation & Compensation Phase
    if (failedStepIndex !== -1) {
      this.logger.warn(`Saga ${tx.id} failed at step ${failedStepIndex}. Beginning reverse compensation...`);
      tx.state = SagaState.COMPENSATING;
      sagaLog.save(tx);

      // Rollback executed steps in reverse order
      for (let i = failedStepIndex - 1; i >= 0; i--) {
        const step = this.steps[i];
        const stepResult = tx.stepResults[step.name];

        this.logger.info(`Executing compensation for step: ${step.name}`);
        try {
          const compResult = await TimeoutUtils.withTimeout(
            () => step.executeCompensation(context, stepResult),
            step.timeoutMs,
            `Compensation for step '${step.name}' timed out`
          );

          tx.compensatedSteps.push({
            name: step.name,
            status: 'COMPENSATED',
            result: compResult,
            timestamp: new Date().toISOString()
          });
        } catch (compErr) {
          this.logger.critical(`Compensation failed for step '${step.name}': ${compErr.message}`);
          tx.compensatedSteps.push({
            name: step.name,
            status: 'COMPENSATION_FAILED',
            error: compErr.message,
            timestamp: new Date().toISOString()
          });
        }
        sagaLog.save(tx);
      }

      tx.state = SagaState.COMPENSATED;
      tx.completedAt = new Date().toISOString();
      tx.durationMs = Math.round(timer() * 100) / 100;
      sagaLog.save(tx);

      const error = new Error(`Saga '${this.sagaName}' failed and was compensated. Reason: ${tx.error.message}`);
      error.transaction = tx.toJSON();
      throw error;
    }

    // 3. Success Completion
    tx.state = SagaState.COMPLETED;
    tx.completedAt = new Date().toISOString();
    tx.durationMs = Math.round(timer() * 100) / 100;
    sagaLog.save(tx);

    this.logger.info(`Saga ${tx.id} ('${this.sagaName}') completed successfully in ${tx.durationMs}ms`);
    return tx.toJSON();
  }
}

module.exports = SagaOrchestrator;
