/**
 * NEXUSDIST - Sharding Studio Frontend Controller
 * Animates dynamic range-based routing, tablet threshold capacity increases, and shard splits.
 */

'use strict';

class ShardingStudioApp {
  constructor() {
    this.logEl = document.getElementById('sharding-log');
    this.btnBulk = document.getElementById('btn-insert-bulk-keys');

    this.s0 = 12;
    this.s1 = 28;
    this.s2 = 8;

    this._initEventListeners();
    this.logEvent('Range Routing Table initialized: 3 Tablets across Node-1, Node-2, Node-3');
  }

  _initEventListeners() {
    this.btnBulk?.addEventListener('click', () => this.insertBulk());
  }

  insertBulk() {
    this.s0 += 15;
    this.s1 += 25;
    this.s2 += 10;

    this.logEvent(`📦 [BULK INSERT] Dispatched 50 keys across range partitions`);

    if (this.s1 > 40) {
      this.logEvent(`⚠️ [CAPACITY WARNING] Shard #1 reached 100% threshold (53 keys)`);
      this.logEvent(`⚡ [AUTO-SPLIT] Shard #1 split into Shard #1a [333 - 500) and Shard #1b [500 - 666) on Node-4!`);
      this.s1 = 20; // reset after split
      if (window.Utils) {
        window.Utils.showToast('Shard #1 split into 2 new partitions on Node-4!', 'success');
      }
    }

    document.getElementById('keys-s0').textContent = `${this.s0} keys`;
    document.getElementById('keys-s1').textContent = `${this.s1} keys`;
    document.getElementById('keys-s2').textContent = `${this.s2} keys`;

    document.getElementById('cap-s0').textContent = `${Math.min(100, Math.floor(this.s0 * 2.5))}%`;
    document.getElementById('cap-s1').textContent = `${Math.min(100, Math.floor(this.s1 * 2.5))}%`;
    document.getElementById('cap-s2').textContent = `${Math.min(100, Math.floor(this.s2 * 2.5))}%`;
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
  window.shardingApp = new ShardingStudioApp();
});
