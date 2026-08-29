/**
 * NEXUSDIST Automated Alert Evaluation Engine
 */

const { database } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { eventBus } = require('../../../shared/events/event-bus');
const { SystemEvents } = require('../../../shared/constants/events');
const { AlertSeverity, AlertStatus } = require('../../../shared/constants/alert-severity');

class AlertEvaluator {
  constructor() {
    this.logger = getLogger('alert-evaluator');
    this.rules = [
      { id: 'rule_cpu_high', name: 'High CPU Threshold Exceeded', metric: 'cpu', threshold: 85, severity: AlertSeverity.WARNING },
      { id: 'rule_err_spike', name: 'Error Rate Spike Detected', metric: 'errorRate', threshold: 5.0, severity: AlertSeverity.CRITICAL }
    ];
  }

  evaluateTelemetry(serviceName, telemetry) {
    const alertTable = database.getTable('alerts');

    for (const rule of this.rules) {
      const val = telemetry[rule.metric];
      if (val !== undefined && val > rule.threshold) {
        // Check if active alert already exists
        const existing = alertTable.findOne({
          service: serviceName,
          metric: rule.metric,
          status: AlertStatus.ACTIVE
        });

        if (!existing) {
          const newAlert = alertTable.insert({
            ruleName: rule.name,
            severity: rule.severity,
            status: AlertStatus.ACTIVE,
            service: serviceName,
            metric: rule.metric,
            value: `${val}`,
            threshold: `> ${rule.threshold}`,
            message: `${rule.name} on service '${serviceName}' (Current: ${val}, Threshold: ${rule.threshold})`,
            triggeredAt: new Date().toISOString()
          });

          this.logger.warn(`Alert Triggered: ${newAlert.message}`);
          eventBus.emit(SystemEvents.ALERT_TRIGGERED, newAlert, { sourceService: 'monitoring-service' });
        }
      }
    }
  }
}

module.exports = new AlertEvaluator();
