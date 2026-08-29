/**
 * NEXUSDIST - Binary RPC Explorer Frontend Controller
 * Demonstrates high-throughput async multiplexing and binary frame hex dumps.
 */

'use strict';

class RPCExplorerApp {
  constructor() {
    this.logEl = document.getElementById('rpc-binary-log');
    this.btnFire = document.getElementById('btn-fire-batch-rpc');
    this.corrCounter = 100;
    this.authCalls = 142;
    this.taskCalls = 328;
    this.analytCalls = 96;

    this._initEventListeners();
    this.logFrame('0x4E58', 1, 'c_0100', 'auth.verifyJwt', '0x9a8f1b2c', 'VERIFIED_OK');
  }

  _initEventListeners() {
    this.btnFire?.addEventListener('click', () => this.fireBatchRPCs());
  }

  async fireBatchRPCs() {
    const services = ['auth-service', 'task-service', 'analytics-service'];
    const methods = ['verifyJwt', 'enqueueTask', 'aggregateMetrics', 'lookupUser'];

    for (let i = 0; i < 10; i++) {
      this.corrCounter++;
      const svc = services[i % services.length];
      const method = methods[i % methods.length];
      const crc = Math.random().toString(16).slice(2, 10);

      this.logFrame('0x4E58', 1, `c_${this.corrCounter}`, `${svc}.${method}`, `0x${crc}`, 'VERIFIED_OK');

      if (svc === 'auth-service') this.authCalls++;
      if (svc === 'task-service') this.taskCalls++;
      if (svc === 'analytics-service') this.analytCalls++;
    }

    document.getElementById('pool-auth-calls').textContent = `${this.authCalls} calls`;
    document.getElementById('pool-task-calls').textContent = `${this.taskCalls} calls`;
    document.getElementById('pool-analyt-calls').textContent = `${this.analytCalls} calls`;

    if (window.Utils) {
      window.Utils.showToast('Dispatched 10 concurrent binary RPCs multiplexed over persistent sockets!', 'success');
    }
  }

  logFrame(magic, type, corrId, method, crc, status) {
    if (!this.logEl) return;
    const time = new Date().toLocaleTimeString();
    const line = document.createElement('div');
    line.style.marginBottom = '4px';
    line.innerHTML = `
      <span style="color: var(--text-muted);">[${time}]</span>
      <span style="color: var(--color-primary-light);">${magic}</span> |
      Type: <b>${type}</b> |
      CorrId: <code>${corrId}</code> |
      Method: <b style="color: var(--color-info);">${method}</b> |
      CRC32: <code>${crc}</code> |
      Status: <span class="badge badge-success">${status}</span>
    `;
    this.logEl.appendChild(line);
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.rpcExplorerApp = new RPCExplorerApp();
});
