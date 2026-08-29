/**
 * NEXUSDIST - Tendermint BFT Consensus Studio Frontend Controller
 * Animates Byzantine Fault Tolerant state transitions: Propose -> Prevote (+2/3 Polka) -> Precommit -> Commit.
 */

'use strict';

class TendermintVisualizerApp {
  constructor() {
    this.logEl = document.getElementById('bft-round-log');
    this.btnPropose = document.getElementById('btn-propose-block');
    this.quorumStatus = document.getElementById('bft-quorum-status');

    this.height = 42;
    this.round = 0;

    this._initEventListeners();
    this.logEvent(`[HEIGHT ${this.height}] Initialized 4-Validator Set (Total Power: 100 VP, Threshold: 67 VP)`);
  }

  _initEventListeners() {
    this.btnPropose?.addEventListener('click', () => this.runBFTSequence());
  }

  async runBFTSequence() {
    this.height++;
    const blockHash = Math.random().toString(36).slice(2, 10);

    // 1. Propose Step
    this.setStepAll('PROPOSE');
    this.logEvent(`📦 [PROPOSE] Val 1 (Leader) proposed Block #${this.height} (Hash: 0x${blockHash})`);
    await this._sleep(600);

    // 2. Prevote Step (+2/3 Polka)
    this.setStepAll('PREVOTE');
    this.logEvent(`🗳️ [PREVOTE] Val 1 (35 VP) + Val 2 (25 VP) + Val 3 (25 VP) cast Prevote -> +2/3 Polka Reached (85/100 VP)!`);
    await this._sleep(600);

    // 3. Precommit Step (+2/3 Precommit)
    this.setStepAll('PRECOMMIT');
    this.logEvent(`🔒 [PRECOMMIT] Validators locked block 0x${blockHash} at Round 0`);
    this.logEvent(`🗳️ [PRECOMMIT] Cast Precommit with 85 VP quorum`);
    await this._sleep(600);

    // 4. Commit Step
    this.setStepAll('COMMIT');
    this.logEvent(`🎉 [COMMIT] Block #${this.height} (0x${blockHash}) appended to Byzantine Replicated Ledger!`);

    this.updateHeights(this.height);
    if (window.Utils) {
      window.Utils.showToast(`Block #${this.height} committed via Tendermint BFT!`, 'success');
    }
  }

  setStepAll(stepName) {
    for (let i = 1; i <= 4; i++) {
      const el = document.getElementById(`val${i}-step`);
      if (el) el.textContent = stepName;
    }
  }

  updateHeights(h) {
    for (let i = 1; i <= 4; i++) {
      const el = document.getElementById(`val${i}-height`);
      if (el) el.textContent = String(h);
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
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.tendermintApp = new TendermintVisualizerApp();
});
