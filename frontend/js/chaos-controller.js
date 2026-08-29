/**
 * NEXUSDIST - Chaos Engineering Studio Frontend Controller
 * Handles UI interactions for fault injection, scenario execution,
 * live experiment history polling, and emergency fault neutralization.
 */

'use strict';

class ChaosStudioApp {
  constructor() {
    this.tableBody = document.getElementById('experiment-history-tbody');
    this.badge = document.getElementById('experiment-count-badge');
    this.customForm = document.getElementById('custom-fault-form');
    this.btnClear = document.getElementById('btn-emergency-clear');

    this._initEventListeners();
    this.loadHistory();
    this.pollInterval = setInterval(() => this.loadHistory(), 3000);
  }

  _initEventListeners() {
    // Scenario Buttons
    document.querySelectorAll('.btn-inject').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const scenario = e.target.getAttribute('data-scenario');
        await this.runScenario(scenario);
      });
    });

    // Custom Form
    if (this.customForm) {
      this.customForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const service = document.getElementById('fault-target-service').value;
        const faultType = document.getElementById('fault-type-select').value;
        const durationSec = parseInt(document.getElementById('fault-duration').value, 10) || 15;

        await this.injectCustomFault(service, faultType, durationSec);
      });
    }

    // Emergency Clear Button
    if (this.btnClear) {
      this.btnClear.addEventListener('click', async () => {
        await this.emergencyClear();
      });
    }
  }

  async runScenario(scenarioId) {
    try {
      if (window.Utils) window.Utils.showToast(`Launching scenario ${scenarioId}...`, 'warning');
      const response = await fetch('/api/monitoring/chaos/experiments/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId })
      });
      const data = await response.json();

      if (data.success || response.status === 202) {
        if (window.Utils) window.Utils.showToast('Chaos Fault Active! Monitoring system reactions...', 'danger');
        this.loadHistory();
      } else {
        if (window.Utils) window.Utils.showToast(data.error || 'Chaos execution failed', 'danger');
      }
    } catch (err) {
      if (window.Utils) window.Utils.showToast(`Error: ${err.message}`, 'danger');
    }
  }

  async injectCustomFault(targetService, faultType, durationSec) {
    try {
      const response = await fetch('/api/monitoring/chaos/experiments/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetService,
          faultType,
          params: { durationMs: durationSec * 1000 }
        })
      });
      const data = await response.json();

      if (data.success || response.status === 202) {
        if (window.Utils) window.Utils.showToast(`Injected ${faultType} into ${targetService}`, 'warning');
        this.loadHistory();
      }
    } catch (err) {
      if (window.Utils) window.Utils.showToast(`Fault injection failed: ${err.message}`, 'danger');
    }
  }

  async emergencyClear() {
    try {
      const response = await fetch('/api/monitoring/chaos/clear', { method: 'POST' });
      const data = await response.json();
      if (window.Utils) window.Utils.showToast('All chaos faults cleared! Cluster restored to normal.', 'success');
      this.loadHistory();
    } catch (err) {
      if (window.Utils) window.Utils.showToast(`Clear failed: ${err.message}`, 'danger');
    }
  }

  async loadHistory() {
    try {
      const response = await fetch('/api/monitoring/chaos/experiments');
      const resData = await response.json();
      const experiments = resData.data ? resData.data.experiments : [];

      if (this.badge) {
        this.badge.textContent = `${experiments.length} Experiments`;
      }

      if (!this.tableBody) return;

      if (experiments.length === 0) {
        this.tableBody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">
              No chaos experiments executed yet. Click a scenario to test cluster resilience.
            </td>
          </tr>
        `;
        return;
      }

      this.tableBody.innerHTML = experiments.map(exp => {
        const isRunning = exp.status === 'RUNNING';
        const statusBadge = isRunning
          ? `<span class="badge badge-warning animate-pulse">RUNNING</span>`
          : `<span class="badge badge-success">COMPLETED</span>`;

        const reaction = exp.observedSystemReaction
          ? (exp.observedSystemReaction.autoRecovered ? 'Auto-Recovered' : 'Normal')
          : 'Pending';

        return `
          <tr>
            <td><code>${exp.experimentId}</code></td>
            <td><b>${exp.scenarioName}</b></td>
            <td><span class="tag tag-service">${exp.targetService}</span></td>
            <td>${statusBadge}</td>
            <td><span class="text-info">${reaction}</span></td>
            <td>${new Date(exp.startedAt).toLocaleTimeString()}</td>
          </tr>
        `;
      }).join('');
    } catch (e) {
      // Backend not running yet
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.chaosApp = new ChaosStudioApp();
});
