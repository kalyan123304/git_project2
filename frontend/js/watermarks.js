/**
 * NEXUSDIST - Streaming Watermarks Studio Frontend Controller
 * Demonstrates event-time vs watermark advancement and late event dead-lettering.
 */

'use strict';

class WatermarksStudioApp {
  constructor() {
    this.events = [];
    this.maxObserved = Date.now();
    this.watermark = this.maxObserved - 3000;
    this.lateCount = 0;
    this.counter = 100;

    this._initEventListeners();
    this.render();
  }

  _initEventListeners() {
    document.getElementById('btn-emit-on-time')?.addEventListener('click', () => this.emitEvent(0));
    document.getElementById('btn-emit-late')?.addEventListener('click', () => this.emitEvent(8000));
  }

  emitEvent(delayMs) {
    this.counter++;
    const now = Date.now();
    const eventTime = now - delayMs;

    let isLate = false;
    if (eventTime < this.watermark) {
      isLate = true;
      this.lateCount++;
    } else {
      this.maxObserved = Math.max(this.maxObserved, eventTime);
      this.watermark = Math.max(this.watermark, this.maxObserved - 3000);
    }

    this.events.unshift({
      id: `ev_${this.counter}`,
      eventTime,
      watermarkAtTime: this.watermark,
      isLate
    });

    this.render();

    if (window.Utils) {
      if (isLate) {
        window.Utils.showToast(`Late Event ev_${this.counter} arrived behind watermark! Diverted to Side-Output.`, 'warning');
      } else {
        window.Utils.showToast(`On-Time Event ev_${this.counter} processed. Watermark advanced!`, 'success');
      }
    }
  }

  render() {
    document.getElementById('wm-max-observed').textContent = new Date(this.maxObserved).toLocaleTimeString();
    document.getElementById('wm-current').textContent = new Date(this.watermark).toLocaleTimeString();
    document.getElementById('wm-late-count').textContent = String(this.lateCount);

    const tbody = document.getElementById('watermarks-event-tbody');
    if (tbody) {
      tbody.innerHTML = this.events.map(e => `
        <tr>
          <td><code>${e.id}</code></td>
          <td>${new Date(e.eventTime).toLocaleTimeString()}.${String(e.eventTime % 1000).padStart(3, '0')}</td>
          <td><code>${new Date(e.watermarkAtTime).toLocaleTimeString()}</code></td>
          <td>
            ${e.isLate
              ? '<span class="badge badge-danger">LATE (Side-Output)</span>'
              : '<span class="badge badge-success">PROCESSED (Window Ready)</span>'}
          </td>
        </tr>
      `).join('');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.watermarksApp = new WatermarksStudioApp();
});
