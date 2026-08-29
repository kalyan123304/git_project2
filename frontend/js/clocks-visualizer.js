/**
 * NEXUSDIST - Distributed Clocks & Causality Frontend Controller
 * Animates Lamport Timestamps, Vector Clocks, and TrueTime intervals
 * across 3 distributed regions with interactive happens-before causal graphs.
 */

'use strict';

class ClocksVisualizerApp {
  constructor() {
    this.canvas = document.getElementById('clocks-timeline-canvas');
    this.ctx = this.canvas?.getContext('2d');

    this.nodes = {
      alpha: { lamport: 1, vector: [1, 0, 0], hlc: { l: Date.now(), c: 0 }, trueTime: 4.2 },
      beta: { lamport: 1, vector: [0, 1, 0], hlc: { l: Date.now(), c: 0 }, trueTime: 5.8 },
      gamma: { lamport: 1, vector: [0, 0, 1], hlc: { l: Date.now(), c: 0 }, trueTime: 6.1 }
    };

    this.events = [
      { fromNode: 'alpha', toNode: 'beta', fromT: 60, toT: 200, label: 'RPC Send' }
    ];

    this._initEventListeners();
    this.updateUI();
    this.renderTimeline();
  }

  _initEventListeners() {
    document.querySelectorAll('.btn-local-event').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const node = e.target.getAttribute('data-node');
        this.recordLocalEvent(node);
      });
    });

    document.getElementById('btn-advance-all-clocks')?.addEventListener('click', () => {
      this.sendCrossNodeRPC('alpha', 'beta');
    });
  }

  recordLocalEvent(nodeKey) {
    const node = this.nodes[nodeKey];
    if (!node) return;

    node.lamport++;
    if (nodeKey === 'alpha') node.vector[0]++;
    if (nodeKey === 'beta') node.vector[1]++;
    if (nodeKey === 'gamma') node.vector[2]++;

    node.hlc.c++;

    if (window.Utils) window.Utils.showToast(`Node ${nodeKey} local event (Lamport: ${node.lamport})`, 'info');
    this.updateUI();
  }

  sendCrossNodeRPC(fromKey, toKey) {
    const fromNode = this.nodes[fromKey];
    const toNode = this.nodes[toKey];
    if (!fromNode || !toNode) return;

    fromNode.lamport++;
    if (fromKey === 'alpha') fromNode.vector[0]++;
    if (fromKey === 'beta') fromNode.vector[1]++;
    if (fromKey === 'gamma') fromNode.vector[2]++;

    // Message transmit
    toNode.lamport = Math.max(fromNode.lamport, toNode.lamport) + 1;
    for (let i = 0; i < 3; i++) {
      toNode.vector[i] = Math.max(fromNode.vector[i], toNode.vector[i]);
    }
    if (toKey === 'alpha') toNode.vector[0]++;
    if (toKey === 'beta') toNode.vector[1]++;
    if (toKey === 'gamma') toNode.vector[2]++;

    toNode.hlc.l = Math.max(fromNode.hlc.l, toNode.hlc.l, Date.now());
    toNode.hlc.c = Math.max(fromNode.hlc.c, toNode.hlc.c) + 1;

    this.events.push({
      fromNode: fromKey,
      toNode: toKey,
      fromT: (this.events.length * 90) % 700 + 40,
      toT: (this.events.length * 90) % 700 + 180,
      label: `Msg #${this.events.length + 1}`
    });

    if (window.Utils) window.Utils.showToast(`RPC Message ${fromKey} -> ${toKey} preserved causal ordering!`, 'success');
    this.updateUI();
    this.renderTimeline();
  }

  updateUI() {
    ['alpha', 'beta', 'gamma'].forEach(k => {
      const node = this.nodes[k];
      const lampEl = document.getElementById(`val-${k}-lamport`);
      const vecEl = document.getElementById(`val-${k}-vector`);
      const hlcEl = document.getElementById(`val-${k}-hlc`);

      if (lampEl) lampEl.textContent = String(node.lamport);
      if (vecEl) vecEl.textContent = `<${node.vector.join(', ')}>`;
      if (hlcEl) hlcEl.textContent = `${node.hlc.l % 100000}:${node.hlc.c}`;
    });
  }

  renderTimeline() {
    if (!this.ctx) return;
    const width = this.canvas.width;
    const height = this.canvas.height;

    this.ctx.clearRect(0, 0, width, height);

    const tracks = {
      alpha: { y: 50, label: 'Node Alpha (US-East)', color: '#6366f1' },
      beta: { y: 120, label: 'Node Beta (EU-West)', color: '#10b981' },
      gamma: { y: 190, label: 'Node Gamma (AP-East)', color: '#f59e0b' }
    };

    // Draw Timelines
    for (const [key, track] of Object.entries(tracks)) {
      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(180, track.y);
      this.ctx.lineTo(width - 40, track.y);
      this.ctx.stroke();

      this.ctx.fillStyle = track.color;
      this.ctx.font = 'bold 12px monospace';
      this.ctx.fillText(track.label, 20, track.y + 4);
    }

    // Draw Causal Messages
    this.events.forEach(ev => {
      const fromTrack = tracks[ev.fromNode];
      const toTrack = tracks[ev.toNode];
      if (!fromTrack || !toTrack) return;

      const startX = 180 + ev.fromT;
      const endX = 180 + ev.toT;

      this.ctx.strokeStyle = '#38bdf8';
      this.ctx.lineWidth = 2;
      this.ctx.setLineDash([3, 3]);

      this.ctx.beginPath();
      this.ctx.moveTo(startX, fromTrack.y);
      this.ctx.lineTo(endX, toTrack.y);
      this.ctx.stroke();
      this.ctx.setLineDash([]);

      // Nodes dots
      this.ctx.fillStyle = '#38bdf8';
      this.ctx.beginPath();
      this.ctx.arc(startX, fromTrack.y, 4, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.beginPath();
      this.ctx.arc(endX, toTrack.y, 4, 0, Math.PI * 2);
      this.ctx.fill();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.clocksApp = new ClocksVisualizerApp();
});
