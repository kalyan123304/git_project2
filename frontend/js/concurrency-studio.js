/**
 * NEXUSDIST - Concurrency Control Studio Frontend Controller
 * Animates lock acquisitions in the granularity tree, verifies compatibility,
 * and simulates Wait-For Graph deadlock detection and victim selection.
 */

'use strict';

class ConcurrencyStudioApp {
  constructor() {
    this.badge = document.getElementById('deadlock-status-badge');
    this.btnDeadlock = document.getElementById('btn-simulate-deadlock');
    this.btnRelease = document.getElementById('btn-release-all-locks');

    this._initEventListeners();
  }

  _initEventListeners() {
    this.btnDeadlock?.addEventListener('click', () => this.simulateDeadlock());
    this.btnRelease?.addEventListener('click', () => this.releaseAll());
  }

  simulateDeadlock() {
    if (this.badge) {
      this.badge.textContent = 'DEADLOCK DETECTED (Cycle: Tx101 -> Tx102 -> Tx101)';
      this.badge.className = 'badge badge-danger animate-pulse';
    }

    const tx1 = document.getElementById('tx-101-status');
    const tx2 = document.getElementById('tx-102-status');

    if (tx1) tx1.textContent = 'WAITING ON Tx 102 (Page 1)';
    if (tx2) tx2.textContent = 'WAITING ON Tx 101 (Page 2)';

    if (window.Utils) {
      window.Utils.showToast('Deadlock Cycle Detected: Tx101 waits on Tx102, Tx102 waits on Tx101!', 'danger');
    }

    setTimeout(() => {
      if (tx2) tx2.textContent = 'ABORTED AS VICTIM (Youngest Tx)';
      if (this.badge) {
        this.badge.textContent = 'RESOLVED (Tx102 Aborted)';
        this.badge.className = 'badge badge-success';
      }
      if (window.Utils) {
        window.Utils.showToast('Deadlock detector aborted Tx102 as victim. Tx101 resumed successfully.', 'warning');
      }
    }, 1500);
  }

  releaseAll() {
    const tx1 = document.getElementById('tx-101-status');
    const tx2 = document.getElementById('tx-102-status');

    if (tx1) tx1.textContent = 'IDLE (All locks released)';
    if (tx2) tx2.textContent = 'IDLE (All locks released)';

    if (this.badge) {
      this.badge.textContent = 'No Cycles (All Free)';
      this.badge.className = 'badge badge-success';
    }

    if (window.Utils) {
      window.Utils.showToast('All hierarchical database locks released cleanly.', 'info');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.concurrencyApp = new ConcurrencyStudioApp();
});
