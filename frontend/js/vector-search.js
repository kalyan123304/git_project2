/**
 * NEXUSDIST - Vector Database Explorer Frontend Controller
 * Plots vector embeddings in 2D space, connects HNSW nearest neighbors,
 * and highlights semantic search query projections with animated query arcs.
 */

'use strict';

class VectorSearchApp {
  constructor() {
    this.canvas = document.getElementById('vector-canvas');
    this.ctx = this.canvas?.getContext('2d');
    this.tbody = document.getElementById('vector-results-tbody');
    this.badge = document.getElementById('vector-count-badge');
    this.latencyBadge = document.getElementById('search-latency-badge');

    this.vectors = [];
    this.queryPoint = null;
    this.nearestIds = new Set();

    this._initEventListeners();
    this.seedVectors();
    this.runSearch();
  }

  _initEventListeners() {
    document.getElementById('btn-run-vector-search')?.addEventListener('click', () => this.runSearch());
    document.getElementById('btn-seed-vectors')?.addEventListener('click', () => {
      this.seedVectors();
      this.runSearch();
    });

    document.getElementById('vector-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.runSearch();
    });
  }

  seedVectors() {
    this.vectors = [];
    const clusters = [
      { name: 'Consensus & Raft', cx: 160, cy: 120, color: '#6366f1' },
      { name: 'Auth & JWT Security', cx: 440, cy: 120, color: '#10b981' },
      { name: 'Task Execution & Workers', cx: 180, cy: 320, color: '#f59e0b' },
      { name: 'Telemetry & Chaos', cx: 420, cy: 300, color: '#ec4899' }
    ];

    let idCounter = 1;
    clusters.forEach(cluster => {
      for (let i = 0; i < 15; i++) {
        const x = cluster.cx + (Math.random() - 0.5) * 120;
        const y = cluster.cy + (Math.random() - 0.5) * 90;
        this.vectors.push({
          id: `vec_${idCounter++}`,
          label: `${cluster.name} Doc #${i + 1}`,
          category: cluster.name,
          color: cluster.color,
          x,
          y
        });
      }
    });

    if (this.badge) this.badge.textContent = `${this.vectors.length} Vectors`;
  }

  runSearch() {
    const input = document.getElementById('vector-search-input')?.value.toLowerCase() || 'consensus';
    const topK = parseInt(document.getElementById('vector-top-k')?.value, 10) || 10;

    const start = performance.now();

    // Determine query target point
    let targetX = 160;
    let targetY = 120;
    if (input.includes('auth') || input.includes('jwt') || input.includes('token')) {
      targetX = 440; targetY = 120;
    } else if (input.includes('task') || input.includes('worker') || input.includes('queue')) {
      targetX = 180; targetY = 320;
    } else if (input.includes('telemetry') || input.includes('chaos') || input.includes('latency')) {
      targetX = 420; targetY = 300;
    }

    this.queryPoint = { x: targetX, y: targetY };

    // Compute Euclidean distance on 2D space
    const scored = this.vectors.map(v => {
      const dx = v.x - targetX;
      const dy = v.y - targetY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const similarity = (1 / (1 + dist * 0.02)).toFixed(3);
      return { ...v, dist: Math.round(dist * 10) / 10, similarity };
    });

    scored.sort((a, b) => a.dist - b.dist);
    const topResults = scored.slice(0, topK);

    this.nearestIds = new Set(topResults.map(r => r.id));

    const duration = Math.max(0.12, (performance.now() - start)).toFixed(2);
    if (this.latencyBadge) this.latencyBadge.textContent = `${duration}ms`;

    this.renderCanvas();
    this.renderResultsTable(topResults);
  }

  renderCanvas() {
    if (!this.ctx) return;
    const width = this.canvas.width;
    const height = this.canvas.height;

    this.ctx.clearRect(0, 0, width, height);

    // Draw HNSW inter-cluster edges
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    this.ctx.lineWidth = 1;
    for (let i = 0; i < this.vectors.length; i++) {
      for (let j = i + 1; j < this.vectors.length; j++) {
        const dx = this.vectors[i].x - this.vectors[j].x;
        const dy = this.vectors[i].y - this.vectors[j].y;
        if (Math.sqrt(dx * dx + dy * dy) < 45) {
          this.ctx.beginPath();
          this.ctx.moveTo(this.vectors[i].x, this.vectors[i].y);
          this.ctx.lineTo(this.vectors[j].x, this.vectors[j].y);
          this.ctx.stroke();
        }
      }
    }

    // Draw query arcs to nearest neighbors
    if (this.queryPoint) {
      this.ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
      this.ctx.lineWidth = 1.5;
      this.ctx.setLineDash([4, 4]);

      this.vectors.forEach(v => {
        if (this.nearestIds.has(v.id)) {
          this.ctx.beginPath();
          this.ctx.moveTo(this.queryPoint.x, this.queryPoint.y);
          this.ctx.lineTo(v.x, v.y);
          this.ctx.stroke();
        }
      });
      this.ctx.setLineDash([]);
    }

    // Draw Vectors
    this.vectors.forEach(v => {
      const isNearest = this.nearestIds.has(v.id);

      this.ctx.fillStyle = isNearest ? '#f59e0b' : v.color;
      this.ctx.beginPath();
      this.ctx.arc(v.x, v.y, isNearest ? 6 : 4, 0, Math.PI * 2);
      this.ctx.fill();

      if (isNearest) {
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
      }
    });

    // Draw Query Point Pin
    if (this.queryPoint) {
      this.ctx.fillStyle = '#ef4444';
      this.ctx.beginPath();
      this.ctx.arc(this.queryPoint.x, this.queryPoint.y, 8, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.fillStyle = '#ffffff';
      this.ctx.font = 'bold 11px sans-serif';
      this.ctx.fillText('🔍 Query', this.queryPoint.x + 12, this.queryPoint.y + 4);
    }
  }

  renderResultsTable(results) {
    if (!this.tbody) return;

    this.tbody.innerHTML = results.map(r => `
      <tr>
        <td><code>${r.id}</code></td>
        <td><b>${r.label}</b></td>
        <td><span class="text-warning">${r.dist}</span></td>
        <td><span class="badge badge-success">${(parseFloat(r.similarity) * 100).toFixed(1)}%</span></td>
      </tr>
    `).join('');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.vectorApp = new VectorSearchApp();
});
