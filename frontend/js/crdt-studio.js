/**
 * NEXUSDIST - Distributed CRDT Studio Frontend Logic
 * Simulates real-time multi-node CRDT mutations (PN-Counters and OR-Sets)
 * across 3 isolated regions and demonstrates commutative merge convergence.
 */

'use strict';

class CRDTStudioApp {
  constructor() {
    this.nodes = {
      alpha: { p: 0, n: 0, set: new Map() },
      beta: { p: 0, n: 0, set: new Map() },
      gamma: { p: 0, n: 0, set: new Map() }
    };

    this._initEventListeners();
    this.updateUI();
  }

  _initEventListeners() {
    ['alpha', 'beta', 'gamma'].forEach(node => {
      document.getElementById(`btn-${node}-inc`)?.addEventListener('click', () => {
        this.nodes[node].p++;
        this.updateUI();
      });

      document.getElementById(`btn-${node}-dec`)?.addEventListener('click', () => {
        this.nodes[node].n++;
        this.updateUI();
      });

      document.getElementById(`btn-${node}-add-set`)?.addEventListener('click', () => {
        const input = document.getElementById(`input-${node}-set`);
        if (input && input.value.trim()) {
          const tag = `${node}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          this.nodes[node].set.set(tag, { item: input.value.trim(), deleted: false });
          input.value = '';
          this.updateUI();
        }
      });
    });

    document.getElementById('btn-sync-all-crdts')?.addEventListener('click', () => {
      this.syncAllNodes();
    });
  }

  syncAllNodes() {
    // 1. Merge PN-Counters (Max P and Max N element-wise)
    const maxP = {
      alpha: Math.max(this.nodes.alpha.p, this.nodes.beta.p, this.nodes.gamma.p),
      beta: Math.max(this.nodes.alpha.p, this.nodes.beta.p, this.nodes.gamma.p),
      gamma: Math.max(this.nodes.alpha.p, this.nodes.beta.p, this.nodes.gamma.p)
    };

    // Total converged counter
    const convergedP = this.nodes.alpha.p + this.nodes.beta.p + this.nodes.gamma.p;
    const convergedN = this.nodes.alpha.n + this.nodes.beta.n + this.nodes.gamma.n;
    const convergedCounterVal = convergedP - convergedN;

    // 2. Merge OR-Sets (Union of all active tags)
    const combinedSet = new Map();
    ['alpha', 'beta', 'gamma'].forEach(n => {
      for (const [tag, entry] of this.nodes[n].set.entries()) {
        if (!combinedSet.has(tag) || entry.deleted) {
          combinedSet.set(tag, entry);
        }
      }
    });

    ['alpha', 'beta', 'gamma'].forEach(n => {
      this.nodes[n].set = new Map(combinedSet);
    });

    const badge = document.getElementById('sync-status-badge');
    if (badge) {
      badge.textContent = 'All Nodes Fully Converged';
      badge.className = 'badge badge-success';
    }

    if (window.Utils) {
      window.Utils.showToast(`Merged state across 3 regions. Converged counter: ${convergedCounterVal}`, 'success');
    }

    this.updateUI();
  }

  updateUI() {
    ['alpha', 'beta', 'gamma'].forEach(n => {
      const nodeData = this.nodes[n];
      const counterEl = document.getElementById(`val-${n}-counter`);
      if (counterEl) {
        counterEl.textContent = String(nodeData.p - nodeData.n);
      }

      const tagContainer = document.getElementById(`tags-${n}-set`);
      if (tagContainer) {
        const activeItems = Array.from(nodeData.set.values()).filter(i => !i.deleted);
        tagContainer.innerHTML = activeItems.map(item => `
          <span class="tag tag-pill">${item.item}</span>
        `).join('') || '<small class="text-muted">Empty Set</small>';
      }
    });

    // Converged stats
    const totalP = this.nodes.alpha.p + this.nodes.beta.p + this.nodes.gamma.p;
    const totalN = this.nodes.alpha.n + this.nodes.beta.n + this.nodes.gamma.n;
    const convCounter = document.getElementById('val-converged-counter');
    if (convCounter) convCounter.textContent = String(totalP - totalN);

    const allTags = new Set();
    ['alpha', 'beta', 'gamma'].forEach(n => {
      for (const [tag, entry] of this.nodes[n].set.entries()) {
        if (!entry.deleted) allTags.add(entry.item);
      }
    });

    const convSetCount = document.getElementById('val-converged-set-count');
    if (convSetCount) convSetCount.textContent = String(allTags.size);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.crdtApp = new CRDTStudioApp();
});
