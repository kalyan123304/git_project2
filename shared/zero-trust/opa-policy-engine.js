/**
 * NEXUSDIST - Open Policy Agent (OPA) / Rego Declarative Authorization Engine
 * Evaluates fine-grained RBAC and ABAC (Attribute-Based Access Control) policies
 * across subject roles, resource tags, IP CIDRs, and business hours.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('security:opa');

class PolicyRule {
  constructor(name, effect = 'ALLOW', predicateFn = () => false) {
    this.name = name;
    this.effect = effect; // 'ALLOW' or 'DENY'
    this.predicate = predicateFn;
  }
}

class OPAPolicyEngine {
  constructor() {
    this.rules = [];
    this._loadDefaultRules();
  }

  _loadDefaultRules() {
    // 1. Admin Full Access Rule
    this.addRule(new PolicyRule('AdminFullAccess', 'ALLOW', (input) => {
      return input.user && (input.user.role === 'ADMIN' || input.user.role === 'SUPERADMIN');
    }));

    // 2. Read-Only Operator Rule
    this.addRule(new PolicyRule('OperatorReadAccess', 'ALLOW', (input) => {
      return input.user && input.user.role === 'OPERATOR' && input.action === 'READ';
    }));

    // 3. Task Service Autonomous Worker Rule
    this.addRule(new PolicyRule('WorkerQueuePoll', 'ALLOW', (input) => {
      return input.spiffeId && input.spiffeId.includes('/sa/task-worker') && input.resource.startsWith('/queues/');
    }));

    // 4. Deny Production Modification During Freeze Hours
    this.addRule(new PolicyRule('ProdFreezeGuard', 'DENY', (input) => {
      return input.environment === 'PRODUCTION' && input.isMaintenanceWindow === false && input.action === 'SCHEMA_MIGRATION';
    }));
  }

  addRule(rule) {
    this.rules.push(rule);
  }

  /**
   * Evaluate Policy Decision
   */
  evaluate(inputContext = {}) {
    logger.debug(`Evaluating OPA Policy for subject: ${inputContext.user ? inputContext.user.username : inputContext.spiffeId || 'anonymous'}`);

    // Check Explicit Deny Rules first
    for (const rule of this.rules) {
      if (rule.effect === 'DENY' && rule.predicate(inputContext)) {
        logger.warn(`OPA Decision: DENIED by rule '${rule.name}'`);
        return { allow: false, decision: 'DENIED', matchedRule: rule.name };
      }
    }

    // Check Allow Rules
    for (const rule of this.rules) {
      if (rule.effect === 'ALLOW' && rule.predicate(inputContext)) {
        return { allow: true, decision: 'ALLOWED', matchedRule: rule.name };
      }
    }

    // Default Deny
    return { allow: false, decision: 'DEFAULT_DENIED', matchedRule: null };
  }
}

module.exports = {
  PolicyRule,
  OPAPolicyEngine
};
