/**
 * NEXUSDIST - Distributed Coordination Studio Frontend Controller
 * Animates Barrier synchronization thresholds, worker arrivals, and gate openings.
 */

'use strict';

class CoordinationStudioApp {
  constructor() {
    this.logEl = document.getElementById('barrier-log');
    this.btnArrive = document.getElementById('btn-arrive-barrier');
    this.badge = document.getElementById('barrier-quorum-badge');

    this.arrivedCount = 2;

    this._initEventListeners();
    this.logEvent('Barrier "stage_etl_sync" initialized (Threshold: 4 Workers)');
  }

  _initEventListeners() {
    this.btnArrive?.addEventListener('click', () => this.arriveNextWorker());
  }

  arriveNextWorker() {
    if (this.arrivedCount < 4) {
      this.arrivedCount++;
      const wEl = document.getElementById(`w${this.arrivedCount}-status`);
      if (wEl) {
        wEl.textContent = 'ARRIVED';
        wEl.className = 'badge badge-warning';
      }

      this.logEvent(`🚶 Worker #${this.arrivedCount} arrived at Enter Barrier (${this.arrivedCount}/4)`);
      if (this.badge) this.badge.textContent = `${this.arrivedCount}/4 Workers at Barrier`;

      if (this.arrivedCount === 4) {
        this.logEvent(`🎉 ALL 4 WORKERS ARRIVED! Barrier released! Parallel compute unlocked.`);
        if (this.badge) {
          this.badge.textContent = 'BARRIER RELEASED (4/4)';
          this.badge.className = 'badge badge-success';
        }
        for (let i = 1; i <= 4; i++) {
          const el = document.getElementById(`w${i}-status`);
          if (el) {
            el.textContent = 'COMPUTING';
            el.className = 'badge badge-success';
          }
        }
        if (window.Utils) {
          window.Utils.showToast('All 4 workers synchronized! Double-barrier entered successfully.', 'success');
        }
      }
    } else {
      // Reset
      this.arrivedCount = 0;
      this.arriveNextWorker();
    }
  }

  logEvent(msg) {
    if (!this.logEl) return;
    const time = new Date().toLocaleTimeString();
    const line = document.createElement('div');
    line.style.marginBottom = '4px';
    line.innerHTML = `<span style="color: var(--text-muted);">[${time}]</span> ${msg}`;
    this.logEl.appendChild(line);
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.coordinationApp = new CoordinationStudioApp();
});
