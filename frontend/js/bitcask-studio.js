/**
 * NEXUSDIST - Bitcask Storage Studio Frontend Controller
 * Animates in-memory KeyDir hash pointers, append-only disk logging, and Hint File compactions.
 */

'use strict';

class BitcaskStudioApp {
  constructor() {
    this.keyDir = new Map([
      ['user:101', { fileId: 'data_01.db', offset: 0, size: 64 }],
      ['user:102', { fileId: 'data_01.db', offset: 64, size: 72 }],
      ['session:a1', { fileId: 'data_01.db', offset: 136, size: 48 }],
      ['config:timeout', { fileId: 'data_01.db', offset: 184, size: 32 }]
    ]);

    this.diskLog = [
      { offset: 0, key: 'user:101', val: '{"name":"Alice"}', crc: '0x3a4f891b' },
      { offset: 64, key: 'user:102', val: '{"name":"Bob"}', crc: '0x7e220a8c' },
      { offset: 136, key: 'session:a1', val: '{"auth":true}', crc: '0x10bb89ef' },
      { offset: 184, key: 'config:timeout', val: '30000', crc: '0x9923ca10' }
    ];

    this.writeCounter = 103;

    this._initEventListeners();
    this.render();
  }

  _initEventListeners() {
    document.getElementById('btn-bitcask-write')?.addEventListener('click', () => this.appendWrite());
    document.getElementById('btn-bitcask-compact')?.addEventListener('click', () => this.runCompaction());
  }

  appendWrite() {
    const key = `user:${this.writeCounter++}`;
    const val = `{"name":"User_${this.writeCounter}"}`;
    const offset = this.diskLog.length * 64;
    const crc = '0x' + Math.random().toString(16).slice(2, 10);

    this.diskLog.push({ offset, key, val, crc });
    this.keyDir.set(key, { fileId: 'data_01.db', offset, size: 64 });

    this.render();
    if (window.Utils) {
      window.Utils.showToast(`Bitcask: Appended '${key}' to disk (Offset: ${offset}) & updated RAM KeyDir`, 'success');
    }
  }

  runCompaction() {
    const deadCount = Math.max(1, Math.floor(this.diskLog.length * 0.3));
    this.diskLog = this.diskLog.slice(deadCount);

    this.render();
    if (window.Utils) {
      window.Utils.showToast(`Bitcask Compaction: Reclaimed ${deadCount} dead versions into compact Hint File!`, 'warning');
    }
  }

  render() {
    const keydirTbody = document.getElementById('keydir-tbody');
    const diskTbody = document.getElementById('disk-records-tbody');

    if (keydirTbody) {
      const rows = [];
      for (const [k, v] of this.keyDir.entries()) {
        rows.push(`<tr><td><code>${k}</code></td><td>${v.fileId}</td><td>${v.offset}</td><td>${v.size}B</td></tr>`);
      }
      keydirTbody.innerHTML = rows.join('');
    }

    if (diskTbody) {
      diskTbody.innerHTML = this.diskLog.map(d => `
        <tr><td>${d.offset}</td><td><code>${d.key}</code></td><td>${d.val}</td><td><code>${d.crc}</code></td></tr>
      `).join('');
    }

    document.getElementById('keydir-count-badge').textContent = `${this.keyDir.size} Active Pointers`;
    document.getElementById('disk-records-badge').textContent = `${this.diskLog.length} Records`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.bitcaskApp = new BitcaskStudioApp();
});
