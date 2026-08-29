/**
 * NEXUSDIST - Zero-Trust & OPA Playground Frontend Controller
 * Evaluates OPA authorization policies dynamically and formats SVID tokens.
 */

'use strict';

class ZeroTrustApp {
  constructor() {
    this.form = document.getElementById('opa-eval-form');
    this.badge = document.getElementById('opa-decision-badge');
    this.jsonOutput = document.getElementById('opa-decision-json');
    this.btnMint = document.getElementById('btn-mint-svid');

    this._initEventListeners();
  }

  _initEventListeners() {
    this.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.evaluatePolicy();
    });

    this.btnMint?.addEventListener('click', () => {
      if (window.Utils) {
        window.Utils.showToast('Minted new X.509 SVID (spiffe://nexusdist.mesh/ns/prod/sa/task-worker) with 1h TTL', 'success');
      }
    });
  }

  evaluatePolicy() {
    const subject = document.getElementById('opa-subject')?.value || '';
    const resource = document.getElementById('opa-resource')?.value || '';
    const action = document.getElementById('opa-action')?.value || 'READ';

    let allow = false;
    let matchedRule = 'DefaultDeny';

    if (subject.includes('admin')) {
      allow = true;
      matchedRule = 'AdminFullAccess';
    } else if (subject.includes('task-worker') && resource.startsWith('/queues/')) {
      allow = true;
      matchedRule = 'WorkerQueuePoll';
    } else if (action === 'READ' && subject.includes('operator')) {
      allow = true;
      matchedRule = 'OperatorReadAccess';
    } else if (action === 'SCHEMA_MIGRATION') {
      allow = false;
      matchedRule = 'ProdFreezeGuard';
    }

    const decision = {
      allow,
      decision: allow ? 'ALLOWED' : 'DENIED',
      matchedRule,
      subject,
      resource,
      action,
      evaluatedAt: new Date().toISOString()
    };

    if (this.badge) {
      this.badge.textContent = decision.decision;
      this.badge.className = allow ? 'badge badge-success' : 'badge badge-danger';
    }

    if (this.jsonOutput) {
      this.jsonOutput.textContent = JSON.stringify(decision, null, 2);
    }

    if (window.Utils) {
      window.Utils.showToast(`OPA Decision: ${decision.decision} (Rule: ${matchedRule})`, allow ? 'success' : 'danger');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.zeroTrustApp = new ZeroTrustApp();
});
