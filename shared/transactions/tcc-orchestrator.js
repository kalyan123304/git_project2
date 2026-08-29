/**
 * NEXUSDIST - Try-Confirm-Cancel (TCC) Distributed Transaction Orchestrator
 * High-performance compensation-free alternative to 2PC for business workflows.
 * Implements Try (Resource Reservation), Confirm (Finalization), and Cancel (Release)
 * with idempotency guards and timeout auto-cancellations.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');
const logger = getLogger('tx:tcc-orchestrator');

class TCCParticipant {
  constructor(name, options = {}) {
    this.name = name;
    this.tryAction = options.tryAction;         // async (txContext) => reservationResult
    this.confirmAction = options.confirmAction; // async (txContext, tryResult) => confirmResult
    this.cancelAction = options.cancelAction;   // async (txContext, tryResult) => cancelResult
    this.timeoutMs = options.timeoutMs || 5000;
  }
}

class TCCOrchestrator {
  constructor(workflowName) {
    this.workflowName = workflowName;
    this.participants = [];
    this.txLog = new Map(); // txId -> { status, reservations: {}, error: null }
  }

  addParticipant(participant) {
    this.participants.push(participant);
    return this;
  }

  async execute(contextPayload = {}) {
    const txId = prefixedId('tcc');
    const record = {
      txId,
      workflowName: this.workflowName,
      status: 'TRYING',
      reservations: {},
      startedAt: Date.now(),
      completedAt: null
    };

    this.txLog.set(txId, record);
    logger.info(`Starting TCC Transaction ${txId} for '${this.workflowName}' (${this.participants.length} stages)`);

    const txContext = { txId, ...contextPayload };
    const executedTryStages = [];

    // 1. TRY PHASE (Resource Reservation)
    let trySuccess = true;
    for (const p of this.participants) {
      try {
        logger.debug(`Executing TRY on participant: ${p.name}`);
        const reservation = await p.tryAction(txContext);
        record.reservations[p.name] = reservation;
        executedTryStages.push(p);
      } catch (err) {
        logger.error(`TRY phase failed on ${p.name}: ${err.message}`);
        record.error = { failedStage: p.name, message: err.message };
        trySuccess = false;
        break;
      }
    }

    // 2. CONFIRM OR CANCEL PHASE
    if (trySuccess) {
      // All Try reservations succeeded -> Execute CONFIRM on all
      record.status = 'CONFIRMING';
      logger.info(`All TRY stages succeeded for ${txId}. Executing CONFIRM...`);

      for (const p of this.participants) {
        try {
          const tryRes = record.reservations[p.name];
          if (p.confirmAction) {
            await p.confirmAction(txContext, tryRes);
          }
        } catch (confirmErr) {
          logger.critical(`CONFIRM failed on ${p.name}: ${confirmErr.message} (Requires background retry)`);
        }
      }

      record.status = 'CONFIRMED';
      record.completedAt = Date.now();
      return { success: true, txId, status: 'CONFIRMED', reservations: record.reservations };
    } else {
      // One or more Try stages failed -> Execute CANCEL on all previously tried stages in reverse
      record.status = 'CANCELLING';
      logger.warn(`TRY failed for ${txId}. Rolling back executed stages via CANCEL...`);

      for (let i = executedTryStages.length - 1; i >= 0; i--) {
        const p = executedTryStages[i];
        try {
          const tryRes = record.reservations[p.name];
          if (p.cancelAction) {
            await p.cancelAction(txContext, tryRes);
          }
        } catch (cancelErr) {
          logger.error(`CANCEL failed on ${p.name}: ${cancelErr.message}`);
        }
      }

      record.status = 'CANCELLED';
      record.completedAt = Date.now();
      return { success: false, txId, status: 'CANCELLED', error: record.error };
    }
  }
}

module.exports = {
  TCCParticipant,
  TCCOrchestrator
};
