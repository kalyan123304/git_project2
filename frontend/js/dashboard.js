/**
 * NEXUSDIST Executive Dashboard Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('dashboard-view')) return;

  // Initialize charts and load summary
  await loadDashboardData();

  // Listen to live WebSocket cluster events
  window.ws.on('CLUSTER_EVENT', (event) => {
    appendActivityItem(event);
    updateLiveMetrics(event);
  });

  window.ws.on('TRACE_SPAN', (span) => {
    // Optionally update live throughput sparkline
  });
});

async function loadDashboardData() {
  try {
    const overview = await window.api.get('/api/analytics/overview');
    if (!overview) return;

    // Populate stat counters
    if (document.getElementById('stat-total-services')) {
      document.getElementById('stat-total-services').innerText = overview.summary.activeServices || '7';
    }
    if (document.getElementById('stat-active-rps')) {
      document.getElementById('stat-active-rps').innerText = `${overview.summary.currentRps || 142} req/s`;
    }
    if (document.getElementById('stat-total-tasks')) {
      document.getElementById('stat-total-tasks').innerText = Utils.formatNumber(overview.summary.totalTasks || 24);
    }
    if (document.getElementById('stat-cluster-health')) {
      document.getElementById('stat-cluster-health').innerText = `${overview.summary.clusterHealthScore || 99.2}%`;
    }

    // Render Throughput Line Chart
    if (overview.timeSeries && document.getElementById('chart-throughput')) {
      const rpsData = overview.timeSeries.map(m => m.requestRate || 100);
      NexusCharts.renderLineChart('chart-throughput', [
        { data: rpsData, color: '#6366f1', fillColor: 'rgba(99, 102, 241, 0.25)' }
      ]);
    }

    // Render Latency Line Chart
    if (overview.timeSeries && document.getElementById('chart-latency')) {
      const latencyData = overview.timeSeries.map(m => m.avgLatency || 15);
      NexusCharts.renderLineChart('chart-latency', [
        { data: latencyData, color: '#10b981', fillColor: 'rgba(16, 185, 129, 0.25)' }
      ]);
    }
  } catch (err) {
    console.error('Failed to load dashboard data:', err);
  }
}

function appendActivityItem(event) {
  const feed = document.getElementById('activity-feed');
  if (!feed) return;

  const item = document.createElement('div');
  item.className = 'activity-item animate-fade-in';

  let badgeColor = '#6366f1';
  if (event.category === 'SECURITY') badgeColor = '#10b981';
  if (event.category === 'CHAOS' || event.name.includes('failed')) badgeColor = '#ef4444';
  if (event.category === 'ALERT') badgeColor = '#f59e0b';

  item.innerHTML = `
    <div class="activity-icon-badge" style="background: ${badgeColor}20; color: ${badgeColor};">●</div>
    <div class="activity-content">
      <div class="activity-title">${event.name}</div>
      <div class="activity-meta">
        <span>${event.sourceService || 'cluster'}</span>
        <span>•</span>
        <span>${Utils.timeAgo(event.timestamp)}</span>
      </div>
    </div>
  `;

  feed.prepend(item);
  if (feed.children.length > 20) {
    feed.lastElementChild.remove();
  }
}

function updateLiveMetrics(event) {
  if (event.name === 'task.completed') {
    const taskCountElem = document.getElementById('stat-total-tasks');
    if (taskCountElem) {
      const curr = parseInt(taskCountElem.innerText.replace(/,/g, ''), 10) || 0;
      taskCountElem.innerText = Utils.formatNumber(curr + 1);
    }
  }
}
