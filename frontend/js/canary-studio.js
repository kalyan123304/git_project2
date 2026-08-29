/**
 * NEXUSDIST - Canary Deployment Studio Frontend Controller
 * Dynamically adjusts traffic allocation percentages and evaluates consistent hash cohorts.
 */

'use strict';

class CanaryStudioApp {
  constructor() {
    this.slider = document.getElementById('canary-slider');
    this.badge = document.getElementById('canary-pct-badge');
    this.btnRamp = document.getElementById('btn-ramp-up');
    this.btnAbort = document.getElementById('btn-abort-canary');
    this.btnTest = document.getElementById('btn-test-user');

    this._initEventListeners();
  }

  _initEventListeners() {
    this.slider?.addEventListener('input', (e) => this.setPercentage(parseInt(e.target.value, 10)));
    this.btnRamp?.addEventListener('click', () => this.rampUp());
    this.btnAbort?.addEventListener('click', () => this.abortCanary());
    this.btnTest?.addEventListener('click', () => this.testUser());
  }

  setPercentage(pct) {
    if (this.badge) {
      this.badge.textContent = `${pct}% Canary Active`;
      this.badge.className = pct === 0 ? 'badge badge-neutral' : pct === 100 ? 'badge badge-success' : 'badge badge-warning';
    }
  }

  rampUp() {
    if (!this.slider) return;
    const cur = parseInt(this.slider.value, 10);
    const next = Math.min(100, cur + 10);
    this.slider.value = String(next);
    this.setPercentage(next);
    if (window.Utils) {
      window.Utils.showToast(`Ramped up Canary deployment to ${next}% of cluster traffic`, 'info');
    }
  }

  abortCanary() {
    if (!this.slider) return;
    this.slider.value = '0';
    this.setPercentage(0);
    if (window.Utils) {
      window.Utils.showToast('🛑 Emergency Canary Rollback! 100% traffic shifted back to Baseline.', 'danger');
    }
  }

  testUser() {
    const userId = document.getElementById('test-user-id')?.value || 'usr_test';
    const pct = parseInt(this.slider?.value || '15', 10);

    // Simple hash simulation
    let hash = 0;
    for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) % 100;

    const isCanary = hash < pct;
    const resultBadge = document.getElementById('cohort-result-badge');

    if (resultBadge) {
      resultBadge.textContent = isCanary ? 'CANARY (v1.5.0-rc2)' : 'BASELINE (v1.4.1)';
      resultBadge.className = isCanary ? 'badge badge-warning' : 'badge badge-success';
    }

    if (window.Utils) {
      window.Utils.showToast(`User '${userId}' routed to ${isCanary ? 'CANARY' : 'BASELINE'} cohort (Bucket: ${hash})`, 'info');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.canaryApp = new CanaryStudioApp();
});
