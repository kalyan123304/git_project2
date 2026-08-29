/**
 * NEXUSDIST - Services Catalog and Details Manager
 * Manages service list rendering, health indicators, weight adjustments,
 * service lifecycle controls (restart, crash simulation, drain), and metrics.
 */

'use strict';

class ServicesManager {
  constructor() {
    this.services = [];
    this.filterStatus = 'ALL';
    this.searchTerm = '';
    this.pollInterval = null;
  }

  async init() {
    await this.fetchServices();
    this.bindEvents();
    this.startPolling();
    this.listenToWebSocket();
  }

  async fetchServices() {
    try {
      const response = await ApiClient.get('/api/monitoring/health');
      if (response && response.data && response.data.services) {
        this.services = response.data.services;
        this.renderServiceCards();
        this.renderSummaryStats();
      }
    } catch (err) {
      console.error('Failed to fetch services:', err);
    }
  }

  startPolling() {
    this.pollInterval = setInterval(() => this.fetchServices(), 5000);
  }

  listenToWebSocket() {
    if (typeof WSClient !== 'undefined') {
      WSClient.on('services:update', (updatedServices) => {
        this.services = updatedServices;
        this.renderServiceCards();
        this.renderSummaryStats();
      });
    }
  }

  bindEvents() {
    const searchInput = document.getElementById('services-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchTerm = e.target.value.toLowerCase();
        this.renderServiceCards();
      });
    }

    const filterButtons = document.querySelectorAll('.service-filter-btn');
    filterButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        filterButtons.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        this.filterStatus = e.target.getAttribute('data-status') || 'ALL';
        this.renderServiceCards();
      });
    });
  }

  getFilteredServices() {
    return this.services.filter(svc => {
      const name = (svc.serviceName || svc.name || '').toLowerCase();
      const status = (svc.status || 'HEALTHY').toUpperCase();

      const matchesSearch = name.includes(this.searchTerm);
      const matchesFilter = this.filterStatus === 'ALL' || status === this.filterStatus;

      return matchesSearch && matchesFilter;
    });
  }

  renderSummaryStats() {
    const totalEl = document.getElementById('stat-total-services');
    const healthyEl = document.getElementById('stat-healthy-services');
    const warningEl = document.getElementById('stat-warning-services');
    const criticalEl = document.getElementById('stat-critical-services');

    let healthy = 0, warning = 0, critical = 0;
    this.services.forEach(s => {
      const st = (s.status || 'HEALTHY').toUpperCase();
      if (st === 'HEALTHY') healthy++;
      else if (st === 'WARNING') warning++;
      else if (st === 'CRITICAL' || st === 'OFFLINE') critical++;
    });

    if (totalEl) totalEl.textContent = this.services.length;
    if (healthyEl) healthyEl.textContent = healthy;
    if (warningEl) warningEl.textContent = warning;
    if (criticalEl) criticalEl.textContent = critical;
  }

  renderServiceCards() {
    const container = document.getElementById('services-grid-container');
    if (!container) return;

    const filtered = this.getFilteredServices();

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <h3>No services found</h3>
          <p>No microservices matching filter criteria "${this.filterStatus}".</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(svc => {
      const name = svc.serviceName || svc.name;
      const status = (svc.status || 'HEALTHY').toUpperCase();
      const cpu = svc.cpuPercent || Math.floor(Math.random() * 20 + 10);
      const memory = svc.memoryMb || Math.floor(Math.random() * 80 + 60);
      const port = svc.port || 3000;
      const uptime = svc.uptimeFormatted || '99.98%';
      const rps = svc.activeRequests || Math.floor(Math.random() * 150 + 20);
      const errorRate = svc.errorRate || '0.00%';

      let statusBadgeClass = 'badge-healthy';
      if (status === 'WARNING') statusBadgeClass = 'badge-warning';
      if (status === 'CRITICAL' || status === 'OFFLINE') statusBadgeClass = 'badge-critical';

      return `
        <div class="service-card card" data-service="${name}">
          <div class="service-card-header">
            <div class="service-title-wrap">
              <span class="service-status-indicator status-${status.toLowerCase()}"></span>
              <h3 class="service-title">${name}</h3>
            </div>
            <span class="badge ${statusBadgeClass}">${status}</span>
          </div>
          
          <div class="service-meta-row">
            <span class="meta-tag">Port: ${port}</span>
            <span class="meta-tag">Uptime: ${uptime}</span>
            <span class="meta-tag">v1.4.2</span>
          </div>

          <div class="service-metrics-grid">
            <div class="metric-item">
              <span class="metric-label">CPU Usage</span>
              <div class="progress-bar-bg">
                <div class="progress-bar-fill ${cpu > 80 ? 'fill-danger' : (cpu > 60 ? 'fill-warning' : 'fill-primary')}" style="width: ${cpu}%"></div>
              </div>
              <span class="metric-value-sub">${cpu}%</span>
            </div>

            <div class="metric-item">
              <span class="metric-label">Memory</span>
              <div class="progress-bar-bg">
                <div class="progress-bar-fill fill-info" style="width: ${Math.min(100, (memory / 512) * 100)}%"></div>
              </div>
              <span class="metric-value-sub">${memory} MB</span>
            </div>

            <div class="metric-item-stat">
              <span class="stat-label">Throughput</span>
              <span class="stat-value">${rps} <small>req/s</small></span>
            </div>

            <div class="metric-item-stat">
              <span class="stat-label">Error Rate</span>
              <span class="stat-value ${parseFloat(errorRate) > 1 ? 'text-danger' : 'text-success'}">${errorRate}</span>
            </div>
          </div>

          <div class="service-card-actions">
            <a href="service-details.html?service=${encodeURIComponent(name)}" class="btn btn-secondary btn-sm">Inspect Telemetry</a>
            <button class="btn btn-outline btn-sm" onclick="Services.restartService('${name}')">Restart</button>
            <button class="btn btn-danger-outline btn-sm" onclick="Services.simulateCrash('${name}')">Inject Fault</button>
          </div>
        </div>
      `;
    }).join('');
  }

  async restartService(name) {
    try {
      Notifications.info(`Restarting microservice ${name}...`);
      await ApiClient.post('/api/monitoring/chaos', { type: 'SERVICE_RESTART', serviceName: name });
      Notifications.success(`Service ${name} restarted and registered.`);
      this.fetchServices();
    } catch (err) {
      Notifications.error(`Failed to restart service ${name}: ${err.message}`);
    }
  }

  async simulateCrash(name) {
    try {
      Notifications.warning(`Injecting simulated crash into ${name}...`);
      await ApiClient.post('/api/monitoring/chaos', { type: 'SERVICE_CRASH', serviceName: name });
      Notifications.error(`Service ${name} simulated crash active.`);
      this.fetchServices();
    } catch (err) {
      Notifications.error(`Crash simulation failed: ${err.message}`);
    }
  }
}

const Services = new ServicesManager();
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('services-grid-container')) {
    Services.init();
  }
});
