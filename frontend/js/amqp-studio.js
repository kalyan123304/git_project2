/**
 * NEXUSDIST - AMQP Exchange Studio Frontend Controller
 * Demonstrates live topic wildcard matching, fanout broadcasting, and queue routing.
 */

'use strict';

class AMQPStudioApp {
  constructor() {
    this.form = document.getElementById('amqp-publish-form');
    this.q1 = 0;
    this.q2 = 0;
    this.q3 = 0;

    this._initEventListeners();
  }

  _initEventListeners() {
    this.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.publishMessage();
    });
  }

  publishMessage() {
    const exchange = document.getElementById('amqp-exchange-select')?.value;
    const rKey = document.getElementById('amqp-routing-key')?.value.trim();

    let q1Match = false;
    let q2Match = false;
    let q3Match = false;

    if (exchange === 'amq.fanout') {
      q1Match = true; q2Match = true; q3Match = true;
    } else {
      if (rKey.startsWith('orders.us.')) q1Match = true;
      if (rKey.startsWith('orders.')) q2Match = true;
      if (rKey.startsWith('orders.eu.')) q3Match = true;
    }

    if (q1Match) this.q1++;
    if (q2Match) this.q2++;
    if (q3Match) this.q3++;

    const count1 = document.getElementById('count-q1');
    const count2 = document.getElementById('count-q2');
    const count3 = document.getElementById('count-q3');

    if (count1) count1.textContent = `${this.q1} msgs`;
    if (count2) count2.textContent = `${this.q2} msgs`;
    if (count3) count3.textContent = `${this.q3} msgs`;

    const matchedCount = (q1Match ? 1 : 0) + (q2Match ? 1 : 0) + (q3Match ? 1 : 0);
    if (window.Utils) {
      window.Utils.showToast(`Published message routed to ${matchedCount} matching queues!`, 'success');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.amqpApp = new AMQPStudioApp();
});
