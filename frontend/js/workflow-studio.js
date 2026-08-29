/**
 * NEXUSDIST - Visual DAG Workflow Studio Frontend Controller
 * Renders interactive node-link diagrams on HTML5 Canvas and animates
 * parallel stage executions, dependencies, and completion statuses.
 */

'use strict';

class WorkflowStudioApp {
  constructor() {
    this.canvas = document.getElementById('dag-canvas');
    this.ctx = this.canvas?.getContext('2d');
    this.statusBadge = document.getElementById('dag-status-badge');
    this.tableBody = document.getElementById('workflow-history-tbody');

    this.nodes = [
      { id: 'extract_db', name: 'Extract Postgres DB', x: 80, y: 80, status: 'PENDING' },
      { id: 'extract_api', name: 'Extract REST Feeds', x: 80, y: 190, status: 'PENDING' },
      { id: 'extract_logs', name: 'Extract S3 Logs', x: 80, y: 300, status: 'PENDING' },
      { id: 'transform', name: 'Data Cleanse & Dedup', x: 340, y: 190, status: 'PENDING' },
      { id: 'validate', name: 'Schema Validation', x: 580, y: 190, status: 'PENDING' },
      { id: 'load', name: 'Load Warehouse', x: 800, y: 120, status: 'PENDING' },
      { id: 'notify', name: 'Slack Notification', x: 800, y: 260, status: 'PENDING' }
    ];

    this.edges = [
      ['extract_db', 'transform'],
      ['extract_api', 'transform'],
      ['extract_logs', 'transform'],
      ['transform', 'validate'],
      ['validate', 'load'],
      ['validate', 'notify']
    ];

    this.runs = [
      { runId: 'wfrun_demo_101', name: 'Distributed ETL Data Ingestion Pipeline', stages: 7, status: 'COMPLETED', duration: '420ms', started: '2 mins ago' }
    ];

    this._initEventListeners();
    this.renderDAG();
    this.renderHistory();
  }

  _initEventListeners() {
    document.getElementById('btn-trigger-etl')?.addEventListener('click', () => {
      this.executePipeline();
    });
  }

  async executePipeline() {
    if (this.statusBadge) {
      this.statusBadge.textContent = 'RUNNING';
      this.statusBadge.className = 'badge badge-warning animate-pulse';
    }

    if (window.Utils) window.Utils.showToast('Triggered Distributed ETL Pipeline Execution', 'info');

    // Stage 1: Parallel Extraction
    this.setNodeStatus(['extract_db', 'extract_api', 'extract_logs'], 'RUNNING');
    await this._sleep(800);
    this.setNodeStatus(['extract_db', 'extract_api', 'extract_logs'], 'COMPLETED');

    // Stage 2: Transform
    this.setNodeStatus(['transform'], 'RUNNING');
    await this._sleep(1000);
    this.setNodeStatus(['transform'], 'COMPLETED');

    // Stage 3: Validate
    this.setNodeStatus(['validate'], 'RUNNING');
    await this._sleep(600);
    this.setNodeStatus(['validate'], 'COMPLETED');

    // Stage 4: Parallel Load and Notify
    this.setNodeStatus(['load', 'notify'], 'RUNNING');
    await this._sleep(800);
    this.setNodeStatus(['load', 'notify'], 'COMPLETED');

    if (this.statusBadge) {
      this.statusBadge.textContent = 'COMPLETED (3.2s)';
      this.statusBadge.className = 'badge badge-success';
    }

    this.runs.unshift({
      runId: `wfrun_${Date.now().toString().slice(-6)}`,
      name: 'Distributed ETL Data Ingestion Pipeline',
      stages: 7,
      status: 'COMPLETED',
      duration: '3200ms',
      started: 'Just now'
    });

    this.renderHistory();
    if (window.Utils) window.Utils.showToast('DAG Pipeline completed successfully across 7 distributed worker stages!', 'success');
  }

  setNodeStatus(nodeIds, status) {
    this.nodes.forEach(n => {
      if (nodeIds.includes(n.id)) {
        n.status = status;
      }
    });
    this.renderDAG();
  }

  renderDAG() {
    if (!this.ctx) return;
    const width = this.canvas.width;
    const height = this.canvas.height;

    this.ctx.clearRect(0, 0, width, height);

    // Draw grid background
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    this.ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 30) {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, height);
      this.ctx.stroke();
    }
    for (let y = 0; y < height; y += 30) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(width, y);
      this.ctx.stroke();
    }

    // Draw Edges with Arrows
    this.edges.forEach(([fromId, toId]) => {
      const fromNode = this.nodes.find(n => n.id === fromId);
      const toNode = this.nodes.find(n => n.id === toId);
      if (!fromNode || !toNode) return;

      const isCompleted = fromNode.status === 'COMPLETED';

      this.ctx.strokeStyle = isCompleted ? '#10b981' : '#374151';
      this.ctx.lineWidth = isCompleted ? 3 : 2;

      this.ctx.beginPath();
      this.ctx.moveTo(fromNode.x + 80, fromNode.y + 20);
      this.ctx.lineTo(toNode.x, toNode.y + 20);
      this.ctx.stroke();

      // Arrow head
      const arrowX = toNode.x - 4;
      const arrowY = toNode.y + 20;
      this.ctx.fillStyle = isCompleted ? '#10b981' : '#374151';
      this.ctx.beginPath();
      this.ctx.moveTo(arrowX, arrowY);
      this.ctx.lineTo(arrowX - 8, arrowY - 5);
      this.ctx.lineTo(arrowX - 8, arrowY + 5);
      this.ctx.closePath();
      this.ctx.fill();
    });

    // Draw Nodes
    this.nodes.forEach(node => {
      const isRunning = node.status === 'RUNNING';
      const isCompleted = node.status === 'COMPLETED';

      const borderColor = isRunning ? '#f59e0b' : isCompleted ? '#10b981' : '#4b5563';
      const bgColor = isRunning ? 'rgba(245, 158, 11, 0.15)' : isCompleted ? 'rgba(16, 185, 129, 0.15)' : '#1f2937';

      this.ctx.fillStyle = bgColor;
      this.ctx.strokeStyle = borderColor;
      this.ctx.lineWidth = 2;

      this.ctx.beginPath();
      this.ctx.roundRect(node.x, node.y, 160, 42, 6);
      this.ctx.fill();
      this.ctx.stroke();

      // Node Status Indicator Dot
      this.ctx.fillStyle = borderColor;
      this.ctx.beginPath();
      this.ctx.arc(node.x + 16, node.y + 21, 5, 0, Math.PI * 2);
      this.ctx.fill();

      // Text
      this.ctx.fillStyle = '#ffffff';
      this.ctx.font = 'bold 12px sans-serif';
      this.ctx.fillText(node.name, node.x + 30, node.y + 25);
    });
  }

  renderHistory() {
    if (!this.tableBody) return;
    this.tableBody.innerHTML = this.runs.map(r => `
      <tr>
        <td><code>${r.runId}</code></td>
        <td><b>${r.name}</b></td>
        <td>${r.stages} Stages</td>
        <td><span class="badge badge-success">${r.status}</span></td>
        <td><span class="text-warning">${r.duration}</span></td>
        <td>${r.started}</td>
      </tr>
    `).join('');
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.workflowApp = new WorkflowStudioApp();
});
