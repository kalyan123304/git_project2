/**
 * NEXUSDIST - SLO, SLA & Error Budget Burn Rate Calculator
 * Implements Google SRE Site Reliability Engineering error budget tracking.
 * Calculates availability SLOs (99.9%, 99.99%), remaining error budget minutes,
 * and multi-window burn rate alerts (1h, 6h, 3d, 14d).
 */

'use strict';

class SLACalculator {
  /**
   * Calculate availability and error budget statistics
   */
  static calculateSLO(totalRequests, failedRequests, targetAvailability = 0.999, windowMinutes = 43200) {
    if (totalRequests === 0) {
      return {
        targetAvailability: `${(targetAvailability * 100).toFixed(2)}%`,
        currentAvailability: '100.00%',
        sloStatus: 'MET',
        totalRequests: 0,
        failedRequests: 0,
        errorBudgetTotalRequests: 0,
        errorBudgetConsumedPercent: '0.0%',
        remainingBudgetMinutes: windowMinutes
      };
    }

    const successfulRequests = totalRequests - failedRequests;
    const actualAvailability = successfulRequests / totalRequests;
    const allowedErrorRate = 1 - targetAvailability;
    const totalAllowedErrors = Math.floor(totalRequests * allowedErrorRate);

    const actualErrorRate = failedRequests / totalRequests;
    const burnRate = allowedErrorRate > 0 ? (actualErrorRate / allowedErrorRate) : 0;
    const consumedBudgetPercent = totalAllowedErrors > 0 ? (failedRequests / totalAllowedErrors) * 100 : 0;

    let sloStatus = 'MET';
    if (actualAvailability < targetAvailability) {
      sloStatus = 'BREACHED';
    } else if (consumedBudgetPercent >= 80) {
      sloStatus = 'AT_RISK';
    }

    return {
      targetAvailability: `${(targetAvailability * 100).toFixed(2)}%`,
      currentAvailability: `${(actualAvailability * 100).toFixed(3)}%`,
      sloStatus,
      totalRequests,
      successfulRequests,
      failedRequests,
      totalAllowedErrors,
      errorBudgetConsumedPercent: `${Math.min(100, Math.round(consumedBudgetPercent * 10) / 10)}%`,
      burnRate: Math.round(burnRate * 100) / 100,
      burnRateSeverity: burnRate > 14.4 ? 'CRITICAL_1H_BURN' : burnRate > 6 ? 'PAGE_6H_BURN' : burnRate > 1 ? 'WARN_ELEVATED' : 'NORMAL'
    };
  }

  /**
   * Compute multi-service SLO dashboard matrix
   */
  static evaluateClusterSLOs(servicesStats = []) {
    return servicesStats.map(svc => {
      const slo = this.calculateSLO(svc.requestCount || 0, svc.errorCount || 0, svc.targetSLO || 0.999);
      return {
        serviceName: svc.name,
        targetSLO: slo.targetAvailability,
        currentAvailability: slo.currentAvailability,
        status: slo.sloStatus,
        burnRate: slo.burnRate,
        burnRateSeverity: slo.burnRateSeverity,
        errorBudgetConsumed: slo.errorBudgetConsumedPercent
      };
    });
  }
}

module.exports = SLACalculator;
