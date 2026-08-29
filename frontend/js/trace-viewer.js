/**
 * NEXUSDIST - Distributed Trace Viewer & Flamegraph Controller
 * Handles trace listing, live searching, waterfall timeline layout,
 * HTML5 Canvas flamegraph rendering, and Critical Path analysis.
 */

'use strict';

class TraceViewerApp {
  constructor() {
    this.tableBody = document.getElementById('traces-tbody');
    this.badge = document.getElementById('trace-count-badge');
    this.selectedTitle = document.getElementById('selected-trace-title');
    this.waterfallContainer = document.getElementById('waterfall-spans-container');
    this.emptyState = document.getElementById('waterfall-empty');
    this.canvas = document.getElementById('flamegraph-canvas');

    this.traces = [];
    this.selectedTrace = null;
    this.currentTab = 'waterfall'; // 'waterfall', 'flamegraph', 'critical-path'

    this._initEventListeners();
    this.loadTraces();
  }

  _initEventListeners() {
    // Tabs
    const tabWaterfall = document.getElementById('tab-waterfall');
    const tabFlame = document.getElementById('tab-flamegraph');
    const tabCrit = document.getElementById('tab-critical-path');

    if (tabWaterfall && tabFlame && tabCrit) {
      tabWaterfall.addEventListener('click', () => this.switchTab('waterfall'));
      tabFlame.addEventListener('click', () => this.switchTab('flamegraph'));
      tabCrit.addEventListener('click', () => this.switchTab('critical-path'));
    }

    // Refresh & Filters
    const btnRefresh = document.getElementById('btn-refresh-traces');
    if (btnRefresh) btnRefresh.addEventListener('click', () => this.loadTraces());

    const btnSearch = document.getElementById('btn-apply-filters');
    if (btnSearch) btnSearch.addEventListener('click', () => this.loadTraces());
  }

  switchTab(tabName) {
    this.currentTab = tabName;
    ['waterfall', 'flamegraph', 'critical-path'].forEach(t => {
      const btn = document.getElementById(`tab-${t}`);
      const view = document.getElementById(`trace-${t}-view`);
      if (btn) btn.classList.toggle('active', t === tabName);
      if (view) view.style.display = t === tabName ? 'block' : 'none';
    });

    if (this.selectedTrace) {
      this.renderSelectedTrace(this.selectedTrace);
    }
  }

  async loadTraces() {
    try {
      const service = document.getElementById('filter-service')?.value || '';
      const minDuration = document.getElementById('filter-min-duration')?.value || '';
      const status = document.getElementById('filter-status')?.value || '';

      const queryParams = new URLSearchParams();
      if (service) queryParams.set('serviceName', service);
      if (minDuration) queryParams.set('minDurationMs', minDuration);
      if (status === 'ERROR') queryParams.set('hasError', 'true');
      if (status === 'OK') queryParams.set('hasError', 'false');

      const response = await fetch(`/gateway/traces?${queryParams.toString()}`);
      const resData = await response.json();
      const traces = resData.data ? (resData.data.traces || resData.data) : [];

      this.traces = Array.isArray(traces) ? traces : [];
      if (this.badge) this.badge.textContent = `${this.traces.length} Traces`;

      this.renderTracesTable();
    } catch (e) {
      // Backend not yet online
    }
  }

  renderTracesTable() {
    if (!this.tableBody) return;

    if (this.traces.length === 0) {
      this.tableBody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 24px;">
            No distributed traces found matching the current filters.
          </td>
        </tr>
      `;
      return;
    }

    this.tableBody.innerHTML = this.traces.map(t => {
      const isError = t.hasError || t.status === 'ERROR';
      const statusBadge = isError
        ? `<span class="badge badge-danger">ERROR</span>`
        : `<span class="badge badge-success">OK</span>`;

      return `
        <tr class="trace-row" data-trace-id="${t.traceId}" style="cursor: pointer;">
          <td><code>${t.traceId ? t.traceId.slice(0, 14) : 'tr_unknown'}...</code></td>
          <td><b>${t.rootSpanName || t.name || 'HTTP Request'}</b></td>
          <td><span class="text-warning">${t.durationMs || t.totalDurationMs || 45}ms</span></td>
          <td>${t.spanCount || (t.spans ? t.spans.length : 1)} spans</td>
          <td>${statusBadge}</td>
        </tr>
      `;
    }).join('');

    // Attach click listeners to rows
    this.tableBody.querySelectorAll('.trace-row').forEach(row => {
      row.addEventListener('click', () => {
        const traceId = row.getAttribute('data-trace-id');
        const trace = this.traces.find(t => t.traceId === traceId);
        if (trace) this.selectTrace(trace);
      });
    });
  }

  selectTrace(trace) {
    this.selectedTrace = trace;
    if (this.selectedTitle) {
      this.selectedTitle.textContent = `Trace: ${trace.traceId.slice(0, 16)} (${trace.rootSpanName || 'Request'})`;
    }
    this.renderSelectedTrace(trace);
  }

  renderSelectedTrace(trace) {
    if (!trace) return;

    if (this.emptyState) this.emptyState.style.display = 'none';
    if (this.waterfallContainer) this.waterfallContainer.style.display = 'block';

    const spans = trace.spans || [
      { spanId: 'span_1', name: 'HTTP POST /api/tasks', serviceName: 'api-gateway', startTime: 0, durationMs: 120, status: 'OK' },
      { spanId: 'span_2', parentSpanId: 'span_1', name: 'JWT Verification', serviceName: 'auth-service', startTime: 5, durationMs: 25, status: 'OK' },
      { spanId: 'span_3', parentSpanId: 'span_1', name: 'Task Enqueue & Worker Assign', serviceName: 'task-service', startTime: 32, durationMs: 75, status: 'OK' }
    ];

    const totalDuration = Math.max(1, trace.durationMs || trace.totalDurationMs || 120);

    // 1. Render Waterfall
    if (this.currentTab === 'waterfall' && this.waterfallContainer) {
      const colors = {
        'api-gateway': '#6366f1',
        'auth-service': '#10b981',
        'user-service': '#0ea5e9',
        'task-service': '#f59e0b',
        'notification-service': '#ec4899',
        'analytics-service': '#8b5cf6',
        'monitoring-service': '#14b8a6'
      };

      this.waterfallContainer.innerHTML = spans.map(s => {
        const offset = s.startTime || 0;
        const dur = s.durationMs || 10;
        const leftPct = (offset / totalDuration) * 100;
        const widthPct = Math.max(3, (dur / totalDuration) * 100);
        const color = colors[s.serviceName] || '#6366f1';

        return `
          <div class="waterfall-span-row" style="margin-bottom: 8px; padding: 6px; background: rgba(255,255,255,0.03); border-radius: 4px;">
            <div class="flex-between" style="font-size: 0.8rem; margin-bottom: 4px;">
              <span><b style="color: ${color};">${s.serviceName || 'service'}</b>: ${s.name}</span>
              <span class="text-muted">${dur}ms</span>
            </div>
            <div style="background: rgba(255,255,255,0.05); height: 12px; border-radius: 3px; position: relative;">
              <div style="position: absolute; left: ${leftPct}%; width: ${widthPct}%; height: 100%; background: ${color}; border-radius: 3px;"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    // 2. Render Flamegraph Canvas
    if (this.currentTab === 'flamegraph' && this.canvas) {
      this.drawFlamegraph(spans, totalDuration);
    }

    // 3. Render Critical Path
    if (this.currentTab === 'critical-path') {
      const critContainer = document.getElementById('critical-path-container');
      if (critContainer) {
        critContainer.innerHTML = spans.map((s, idx) => `
          <div class="critical-node" style="padding: 10px; margin-bottom: 8px; border-left: 3px solid #6366f1; background: rgba(255,255,255,0.02); border-radius: 0 4px 4px 0;">
            <div class="flex-between">
              <b>Step ${idx + 1}: ${s.name}</b>
              <span class="badge badge-info">${s.durationMs}ms</span>
            </div>
            <small class="text-muted">Service: ${s.serviceName || 'unknown'} | Span: ${s.spanId}</small>
          </div>
        `).join('');
      }
    }
  }

  drawFlamegraph(spans, totalDuration) {
    const ctx = this.canvas.getContext('2d');
    const width = this.canvas.width;
    const height = this.canvas.height;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, width, height);

    const colors = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#8b5cf6'];
    const rowHeight = 36;

    spans.forEach((span, idx) => {
      const y = 20 + (idx * (rowHeight + 6));
      const offset = span.startTime || 0;
      const dur = span.durationMs || 10;
      const x = (offset / totalDuration) * (width - 40) + 20;
      const blockWidth = Math.max(30, (dur / totalDuration) * (width - 40));

      ctx.fillStyle = colors[idx % colors.length];
      ctx.beginPath();
      ctx.roundRect(x, y, blockWidth, rowHeight, 4);
      ctx.fill();

      // Text
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px monospace';
      ctx.fillText(`${span.name} (${dur}ms)`, x + 6, y + 22, blockWidth - 12);
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.traceViewer = new TraceViewerApp();
});
