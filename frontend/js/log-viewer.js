/**
 * NEXUSDIST Centralized Virtualized Log Stream Viewer
 */

class LogViewer {
  constructor(tableContainerId, options = {}) {
    this.container = document.getElementById(tableContainerId);
    this.logs = [];
    this.maxLogs = options.maxLogs || 500;
    this.filterLevel = null;
    this.filterService = null;
    this.searchQuery = '';
  }

  addLog(logEntry) {
    this.logs.unshift(logEntry);
    if (this.logs.length > this.maxLogs) {
      this.logs.pop();
    }
    this.render();
  }

  setLogs(logsArray) {
    this.logs = logsArray;
    this.render();
  }

  setFilters(service, level, query) {
    this.filterService = service || null;
    this.filterLevel = level || null;
    this.searchQuery = query ? query.toLowerCase() : '';
    this.render();
  }

  render() {
    if (!this.container) return;

    const filtered = this.logs.filter(l => {
      if (this.filterService && l.service !== this.filterService) return false;
      if (this.filterLevel && l.level !== this.filterLevel) return false;
      if (this.searchQuery && !l.message.toLowerCase().includes(this.searchQuery)) return false;
      return true;
    });

    if (filtered.length === 0) {
      this.container.innerHTML = `
        <div style="padding: 2rem; text-align: center; color: var(--text-muted);">
          No matching logs found
        </div>
      `;
      return;
    }

    const levelBadges = {
      'INFO': 'badge-success',
      'WARN': 'badge-warning',
      'ERROR': 'badge-danger',
      'CRITICAL': 'badge-danger',
      'DEBUG': 'badge-neutral'
    };

    let html = `
      <table class="table" style="font-family: var(--font-mono); font-size: 0.8rem;">
        <thead>
          <tr>
            <th style="width: 160px;">Timestamp</th>
            <th style="width: 90px;">Level</th>
            <th style="width: 150px;">Service</th>
            <th>Message</th>
          </tr>
        </thead>
        <tbody>
    `;

    filtered.forEach(log => {
      const badgeClass = levelBadges[log.level] || 'badge-neutral';
      html += `
        <tr>
          <td style="color: var(--text-muted);">${Utils.formatTime(log.timestamp)}</td>
          <td><span class="badge ${badgeClass}">${log.level}</span></td>
          <td style="color: var(--text-accent); font-weight: 600;">${log.service}</td>
          <td style="color: var(--text-primary); word-break: break-all;">${log.message}</td>
        </tr>
      `;
    });

    html += `</tbody></table>`;
    this.container.innerHTML = html;
  }
}

window.LogViewer = LogViewer;
