/**
 * NEXUSDIST Distributed Saga Step Definition
 * Pairs a forward action with an idempotent backward compensation action
 */

class SagaStep {
  constructor(name, options = {}) {
    this.name = name;
    this.action = options.action || options.forward;                 // async (context) => result
    this.compensation = options.compensation || options.compensate;     // async (context, result) => compensationResult
    this.timeoutMs = options.timeoutMs || 10000;
    this.optional = options.optional || false;

    if (typeof this.action !== 'function') {
      throw new Error(`Saga step '${name}' must have a valid forward action function`);
    }
  }

  async executeForward(context) {
    return await this.action(context);
  }

  async executeCompensation(context, stepResult) {
    if (typeof this.compensation === 'function') {
      return await this.compensation(context, stepResult);
    }
    return null;
  }
}

module.exports = SagaStep;
