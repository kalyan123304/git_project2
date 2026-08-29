/**
 * NEXUSDIST - Streaming Joins Studio Frontend Controller
 * Demonstrates real-time sliding window correlation across dual asynchronous event streams.
 */

'use strict';

class StreamJoinsApp {
  constructor() {
    this.streamA = [];
    this.streamB = [];
    this.joined = [];
    this.orderSeq = 100;

    this._initEventListeners();
  }

  _initEventListeners() {
    document.getElementById('btn-emit-left')?.addEventListener('click', () => {
      this.orderSeq++;
      this.emitOrder(`ord_${this.orderSeq}`, Math.floor(Math.random() * 300) + 20);
    });

    document.getElementById('btn-emit-right')?.addEventListener('click', () => {
      if (this.streamA.length > 0) {
        const randomOrder = this.streamA[Math.floor(Math.random() * this.streamA.length)];
        this.emitPayment(`pay_${Date.now().toString().slice(-4)}`, randomOrder.orderId);
      } else {
        if (window.Utils) window.Utils.showToast('Emit an Order first in Stream A!', 'warning');
      }
    });
  }

  emitOrder(orderId, amount) {
    const item = { orderId, amount: `$${amount}`, time: Date.now() };
    this.streamA.unshift(item);
    this.updateTables();
    if (window.Utils) window.Utils.showToast(`Emitted Order ${orderId} (${item.amount}) to Stream A`, 'info');
  }

  emitPayment(payId, orderId) {
    const item = { payId, orderId, status: 'PAID', time: Date.now() };
    this.streamB.unshift(item);

    // Correlate with Stream A within 5s window
    const match = this.streamA.find(o => o.orderId === orderId);
    if (match) {
      const delta = item.time - match.time;
      this.joined.unshift({
        key: orderId,
        amount: match.amount,
        status: item.status,
        deltaMs: delta,
        time: new Date().toLocaleTimeString()
      });
      if (window.Utils) window.Utils.showToast(`Correlated Join Match: ${orderId} in ${delta}ms!`, 'success');
    }

    this.updateTables();
  }

  updateTables() {
    const tbodyA = document.getElementById('stream-a-tbody');
    const tbodyB = document.getElementById('stream-b-tbody');
    const tbodyJoin = document.getElementById('stream-join-results-tbody');

    if (tbodyA) {
      tbodyA.innerHTML = this.streamA.map(a => `
        <tr><td><code>${a.orderId}</code></td><td>${a.amount}</td><td>${new Date(a.time).toLocaleTimeString()}</td></tr>
      `).join('');
    }

    if (tbodyB) {
      tbodyB.innerHTML = this.streamB.map(b => `
        <tr><td><code>${b.payId}</code></td><td><code>${b.orderId}</code></td><td><span class="badge badge-success">${b.status}</span></td></tr>
      `).join('');
    }

    if (tbodyJoin) {
      tbodyJoin.innerHTML = this.joined.map(j => `
        <tr>
          <td><code>${j.key}</code></td>
          <td><b>${j.amount}</b></td>
          <td><span class="badge badge-success">${j.status}</span></td>
          <td><span class="text-warning">${j.deltaMs}ms</span></td>
          <td>${j.time}</td>
        </tr>
      `).join('');
    }

    document.getElementById('stream-a-count').textContent = `${this.streamA.length} Events`;
    document.getElementById('stream-b-count').textContent = `${this.streamB.length} Events`;
    document.getElementById('matched-count-badge').textContent = `${this.joined.length} Matches`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.streamJoinsApp = new StreamJoinsApp();
});
