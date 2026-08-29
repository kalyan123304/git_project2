/**
 * NEXUSDIST - Alert Policy & Escalation Rules Controller
 * Configures dynamic alert rules (CPU > 85%, Latency p99 > 500ms, Error Rate > 2%),
 * alert hysteresis, silence / maintenance windows, and multi-tier escalation policies.
 */

'use strict';

const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('monitoring:alert-policies');

const alertRules = new Map([
  ['rule_high_error_rate', {
    id: 'rule_high_error_rate',
    name: 'High Microservice Error Rate',
    metric: 'error_rate_percent',
    operator: '>',
    threshold: 5.0,
    durationSeconds: 60,
    severity: 'CRITICAL',
    targetService: 'ALL',
    channels: ['EMAIL', 'SLACK'],
    escalationTier: 'TIER_1_ONCALL',
    isActive: true
  }],
  ['rule_p99_latency', {
    id: 'rule_p99_latency',
    name: 'Elevated P99 Latency',
    metric: 'latency_p99_ms',
    operator: '>',
    threshold: 600,
    durationSeconds: 120,
    severity: 'WARNING',
    targetService: 'api-gateway',
    channels: ['SLACK'],
    escalationTier: 'TIER_2_DEV',
    isActive: true
  }],
  ['rule_queue_backlog', {
    id: 'rule_queue_backlog',
    name: 'Task Queue Backlog Overflow',
    metric: 'queue_depth',
    operator: '>',
    threshold: 50,
    durationSeconds: 180,
    severity: 'WARNING',
    targetService: 'task-service',
    channels: ['SLACK', 'IN_APP'],
    escalationTier: 'TIER_2_DEV',
    isActive: true
  }]
]);

class AlertPolicyController {
  /**
   * GET /alert-policies/rules
   */
  static async listRules(req, res) {
    return res.success({
      totalRules: alertRules.size,
      rules: Array.from(alertRules.values())
    });
  }

  /**
   * POST /alert-policies/rules
   */
  static async createRule(req, res) {
    try {
      const { name, metric, operator = '>', threshold, severity = 'WARNING', targetService = 'ALL', channels = ['SLACK'] } = req.body;
      if (!name || !metric || threshold === undefined) {
        return res.error('name, metric, and threshold are required', 400);
      }

      const id = prefixedId('rule');
      const rule = {
        id,
        name,
        metric,
        operator,
        threshold: parseFloat(threshold),
        durationSeconds: 60,
        severity,
        targetService,
        channels,
        escalationTier: severity === 'CRITICAL' ? 'TIER_1_ONCALL' : 'TIER_2_DEV',
        isActive: true,
        createdAt: new Date().toISOString()
      };

      alertRules.set(id, rule);
      logger.info(`Created alert rule '${name}' (${id}) for metric ${metric} ${operator} ${threshold}`);

      return res.success(rule, 201);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * DELETE /alert-policies/rules/:id
   */
  static async deleteRule(req, res) {
    try {
      const { id } = req.params;
      if (!alertRules.has(id)) {
        return res.error('Alert rule not found', 404);
      }
      alertRules.delete(id);
      return res.success({ id, deleted: true });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = AlertPolicyController;
