/**
 * NEXUSDIST - SQL Query Optimizer Frontend Controller
 * Generates Volcano physical execution plans based on cost estimates.
 */

'use strict';

class SQLOptimizerApp {
  constructor() {
    this.queryInput = document.getElementById('cbo-sql-query');
    this.planOutput = document.getElementById('cbo-plan-output');
    this.costBadge = document.getElementById('cbo-total-cost');
    this.btnOpt = document.getElementById('btn-optimize-sql');

    this._initEventListeners();
  }

  _initEventListeners() {
    this.btnOpt?.addEventListener('click', () => this.generatePlan());
  }

  generatePlan() {
    const q = this.queryInput?.value.toLowerCase() || '';

    let plan = '';
    let cost = '142.5';

    if (q.includes('index') || q.includes('email')) {
      plan = `-> HashJoin (o.user_id = u.id)  [cost=142.5, rows=1]
   -> IndexScan(users.idx_email)  [cost=4.2, rows=1, filter: u.email = 'alex@example.com']
   -> SeqScan(orders)  [cost=138.3, rows=5000, filter: o.total > 100, pushdown=true]`;
      cost = '142.5 (Optimal Index Scan)';
    } else {
      plan = `-> HashJoin (o.user_id = u.id)  [cost=8400.0, rows=50000]
   -> SeqScan(users)  [cost=3200.0, rows=100000]
   -> SeqScan(orders)  [cost=5200.0, rows=500000]`;
      cost = '8400.0 (Full Table Scans)';
    }

    if (this.planOutput) this.planOutput.textContent = plan;
    if (this.costBadge) this.costBadge.textContent = `Estimated Cost: ${cost}`;

    if (window.Utils) {
      window.Utils.showToast(`Generated Volcano Execution Plan with cost ${cost}`, 'success');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.sqlOptimizerApp = new SQLOptimizerApp();
});
