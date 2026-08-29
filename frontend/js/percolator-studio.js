/**
 * NEXUSDIST - Google Percolator Studio Frontend Controller
 * Animates Primary Key and Secondary Key lock placement, Prewrite, and Commit phases.
 */

'use strict';

class PercolatorStudioApp {
  constructor() {
    this.logEl = document.getElementById('percolator-log');
    this.btnRun = document.getElementById('btn-run-percolator-tx');
    this.statusBadge = document.getElementById('percolator-tx-status');

    this.aliceBal = 1000;
    this.bobBal = 500;
    this.startTs = 1010;
    this.commitTs = 1015;

    this._initEventListeners();
  }

  _initEventListeners() {
    this.btnRun?.addEventListener('click', () => this.runTransfer());
  }

  async runTransfer() {
    this.startTs += 10;
    this.commitTs = this.startTs + 5;

    if (this.statusBadge) {
      this.statusBadge.textContent = 'RUNNING PREWRITE';
      this.statusBadge.className = 'badge badge-warning animate-pulse';
    }

    this.logEvent(`🚀 [START] Begin Percolator Transaction (startTs=${this.startTs}, Transfer $100 Alice -> Bob)`);

    // Step 1: Prewrite Primary Key (Alice)
    const aliceLockBadge = document.getElementById('alice-lock-badge');
    const aliceLock = document.getElementById('alice-lock');
    const aliceData = document.getElementById('alice-data');

    if (aliceLockBadge) { aliceLockBadge.textContent = 'PRIMARY LOCK'; aliceLockBadge.className = 'badge badge-danger'; }
    if (aliceLock) aliceLock.textContent = `primary, startTs=${this.startTs}`;
    if (aliceData) aliceData.textContent = `startTs=${this.startTs}, val=$${this.aliceBal - 100}`;
    this.logEvent(`🔒 [PREWRITE PRIMARY] Locked Alice (Primary Key) with startTs=${this.startTs}`);
    await this._sleep(700);

    // Step 2: Prewrite Secondary Key (Bob)
    const bobLockBadge = document.getElementById('bob-lock-badge');
    const bobLock = document.getElementById('bob-lock');
    const bobData = document.getElementById('bob-data');

    if (bobLockBadge) { bobLockBadge.textContent = 'SECONDARY LOCK'; bobLockBadge.className = 'badge badge-warning'; }
    if (bobLock) bobLock.textContent = `ptr -> Alice, startTs=${this.startTs}`;
    if (bobData) bobData.textContent = `startTs=${this.startTs}, val=$${this.bobBal + 100}`;
    this.logEvent(`🔒 [PREWRITE SECONDARY] Locked Bob (points to Primary Key 'Alice') with startTs=${this.startTs}`);
    await this._sleep(700);

    // Step 3: Commit Primary Key
    const aliceWrite = document.getElementById('alice-write');
    if (aliceLockBadge) { aliceLockBadge.textContent = 'COMMITTED'; aliceLockBadge.className = 'badge badge-success'; }
    if (aliceLock) aliceLock.textContent = 'null (released)';
    if (aliceWrite) aliceWrite.textContent = `commitTs=${this.commitTs} -> ${this.startTs}`;
    this.aliceBal -= 100;
    document.getElementById('alice-balance').textContent = `$${this.aliceBal}`;
    this.logEvent(`🎉 [COMMIT PRIMARY] Primary Key 'Alice' committed at commitTs=${this.commitTs}! Transaction officially committed.`);
    await this._sleep(700);

    // Step 4: Commit Secondary Key
    const bobWrite = document.getElementById('bob-write');
    if (bobLockBadge) { bobLockBadge.textContent = 'COMMITTED'; bobLockBadge.className = 'badge badge-success'; }
    if (bobLock) bobLock.textContent = 'null (released)';
    if (bobWrite) bobWrite.textContent = `commitTs=${this.commitTs} -> ${this.startTs}`;
    this.bobBal += 100;
    document.getElementById('bob-balance').textContent = `$${this.bobBal}`;
    this.logEvent(`🎉 [COMMIT SECONDARY] Secondary Key 'Bob' committed at commitTs=${this.commitTs}!`);

    if (this.statusBadge) {
      this.statusBadge.textContent = 'TRANSACTION COMMITTED';
      this.statusBadge.className = 'badge badge-success';
    }

    if (window.Utils) {
      window.Utils.showToast('Percolator 2-Phase Snapshot Isolation Transaction committed successfully!', 'success');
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

  _sleep(ms) {
    return new Promise(res => setTimeout(res, ms));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.percolatorApp = new PercolatorStudioApp();
});
