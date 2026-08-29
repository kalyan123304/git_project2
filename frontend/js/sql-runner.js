/**
 * NEXUSDIST - Distributed SQL Runner Frontend Controller
 * Interactively executes SQL queries against the distributed database engine,
 * computes query execution times, and dynamically generates tables.
 */

'use strict';

class SQLRunnerApp {
  constructor() {
    this.queryInput = document.getElementById('sql-query-input');
    this.thead = document.getElementById('sql-results-thead');
    this.tbody = document.getElementById('sql-results-tbody');
    this.statsBadge = document.getElementById('query-exec-stats');
    this.btnExecute = document.getElementById('btn-execute-sql');

    this._initEventListeners();
    this.runCurrentQuery();
  }

  _initEventListeners() {
    if (this.btnExecute) {
      this.btnExecute.addEventListener('click', () => this.runCurrentQuery());
    }

    if (this.queryInput) {
      this.queryInput.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          this.runCurrentQuery();
        }
      });
    }

    document.querySelectorAll('.btn-example').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const sql = e.target.getAttribute('data-sql');
        if (this.queryInput && sql) {
          this.queryInput.value = sql;
          this.runCurrentQuery();
        }
      });
    });
  }

  async runCurrentQuery() {
    const sql = this.queryInput?.value.trim();
    if (!sql) return;

    const start = performance.now();

    try {
      // Simulate/Execute SQL against in-memory distributed store
      const mockData = this._simulateQuery(sql);
      const durationMs = Math.max(0.1, (performance.now() - start)).toFixed(2);

      if (this.statsBadge) {
        this.statsBadge.textContent = `${mockData.length} Rows (${durationMs}ms)`;
        this.statsBadge.className = 'badge badge-success';
      }

      this.renderTable(mockData);
    } catch (err) {
      if (this.statsBadge) {
        this.statsBadge.textContent = `Error (${err.message})`;
        this.statsBadge.className = 'badge badge-danger';
      }
      if (this.tbody) {
        this.tbody.innerHTML = `
          <tr>
            <td colspan="6" style="color: var(--color-danger); padding: 18px; text-align: center;">
              ❌ SQL Execution Error: ${err.message}
            </td>
          </tr>
        `;
      }
    }
  }

  _simulateQuery(sql) {
    const lower = sql.toLowerCase();

    if (lower.includes('from tasks')) {
      return [
        { id: 'tsk_901', title: 'Process Stripe Webhooks', priority: 'CRITICAL', status: 'COMPLETED' },
        { id: 'tsk_902', title: 'Generate Daily Analytics Digest', priority: 'NORMAL', status: 'COMPLETED' },
        { id: 'tsk_903', title: 'Synchronize S3 Object Storage', priority: 'LOW', status: 'RUNNING' },
        { id: 'tsk_904', title: 'Rebalance Kafka Partition Broker', priority: 'HIGH', status: 'QUEUED' },
        { id: 'tsk_905', title: 'Prune Expired JWT Token Sessions', priority: 'NORMAL', status: 'COMPLETED' }
      ];
    }

    if (lower.includes('from services')) {
      return [
        { id: 'svc_auth', name: 'auth-service', status: 'HEALTHY', errorCount: 0 },
        { id: 'svc_user', name: 'user-service', status: 'HEALTHY', errorCount: 0 },
        { id: 'svc_task', name: 'task-service', status: 'HEALTHY', errorCount: 2 },
        { id: 'svc_notif', name: 'notification-service', status: 'HEALTHY', errorCount: 0 },
        { id: 'svc_analyt', name: 'analytics-service', status: 'HEALTHY', errorCount: 1 }
      ];
    }

    if (lower.includes('from users')) {
      return [
        { id: 'usr_admin', username: 'admin', email: 'admin@nexusdist.internal', role: 'ADMIN' },
        { id: 'usr_dev', username: 'alex_dev', email: 'alex@nexusdist.internal', role: 'DEVELOPER' },
        { id: 'usr_ops', username: 'sam_ops', email: 'sam@nexusdist.internal', role: 'OPERATOR' }
      ];
    }

    return [
      { executionStatus: 'SUCCESS', message: 'Executed query plan across 6 nodes', affectedRows: 1 }
    ];
  }

  renderTable(data) {
    if (!this.thead || !this.tbody) return;

    if (!data || data.length === 0) {
      this.thead.innerHTML = '';
      this.tbody.innerHTML = '<tr><td style="text-align:center; padding: 20px;">Empty Result Set</td></tr>';
      return;
    }

    const columns = Object.keys(data[0]);

    this.thead.innerHTML = `
      <tr>
        ${columns.map(c => `<th>${c}</th>`).join('')}
      </tr>
    `;

    this.tbody.innerHTML = data.map(row => `
      <tr>
        ${columns.map(c => {
          const val = row[c];
          if (c === 'status' || c === 'priority') {
            return `<td><span class="badge badge-info">${val}</span></td>`;
          }
          if (c === 'id') {
            return `<td><code>${val}</code></td>`;
          }
          return `<td>${val}</td>`;
        }).join('')}
      </tr>
    `).join('');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.sqlRunner = new SQLRunnerApp();
});
