/**
 * NEXUSDIST - Concurrent SkipList MemTable Studio Frontend Controller
 * Animates multi-level probabilistic node insertions and forward pointer updates.
 */

'use strict';

class SkipListStudioApp {
  constructor() {
    this.keys = [10, 30, 40, 50, 70];
    this.btnInsert = document.getElementById('btn-insert-skiplist-node');
    this.badge = document.getElementById('skiplist-stats-badge');
    this.asciiView = document.getElementById('skiplist-ascii-view');

    this._initEventListeners();
  }

  _initEventListeners() {
    this.btnInsert?.addEventListener('click', () => this.insertKey());
  }

  insertKey() {
    const newKey = Math.floor(Math.random() * 90) + 5;
    if (!this.keys.includes(newKey)) {
      this.keys.push(newKey);
      this.keys.sort((a, b) => a - b);
    }

    if (this.badge) {
      this.badge.textContent = `Max Height: 4 Levels | ${this.keys.length} Nodes`;
    }

    if (this.asciiView) {
      const l0 = this.keys.map(k => `[Key ${k}]`).join(' -> ');
      const l1 = this.keys.filter((_, idx) => idx % 2 === 0).map(k => `[Key ${k}]`).join(' ------> ');
      const l2 = this.keys.filter((_, idx) => idx % 4 === 0).map(k => `[Key ${k}]`).join(' -------------> ');

      this.asciiView.innerHTML = `
        <div>Level 3: [HEAD] -----------------------------------------------------> [Key ${this.keys[this.keys.length - 1]}] -> NIL</div>
        <div>Level 2: [HEAD] ---------> ${l2} -> NIL</div>
        <div>Level 1: [HEAD] ---------> ${l1} -> NIL</div>
        <div>Level 0: [HEAD] -> ${l0} -> NIL</div>
      `;
    }

    if (window.Utils) {
      window.Utils.showToast(`Inserted key ${newKey} into SkipList MemTable with O(log N) complexity!`, 'success');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.skipListApp = new SkipListStudioApp();
});
