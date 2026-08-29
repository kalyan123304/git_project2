/**
 * NEXUSDIST Analytics Service - Controller
 * Exposes platform metrics, time-series data, latency histograms, and reports
 */

const { database } = require('../../../database');
const timeSeriesAggregator = require('../processors/time-series-aggregator');

class AnalyticsController {
  async getOverview(req, res) {
    const metricTable = database.getTable('metrics');
    const taskTable = database.getTable('tasks');
    const userTable = database.getTable('users');
    const serviceTable = database.getTable('services');

    const metrics = metricTable.find({}, { limit: 30, sort: { _createdAt: -1 } }).data;
    const services = serviceTable.find().data;

    let totalRps = 0;
    let totalErrors = 0;
    let avgLatencySum = 0;

    for (const s of services) {
      totalRps += (s.activeRequests || 0);
      totalErrors += (s.errorCount || 0);
    }

    res.success({
      summary: {
        activeServices: services.length,
        totalUsers: userTable.count(),
        totalTasks: taskTable.count(),
        currentRps: totalRps,
        clusterHealthScore: 98.4
      },
      timeSeries: metrics.reverse(),
      servicesSummary: services.map(s => ({
        serviceName: s.serviceName,
        status: s.status,
        cpu: s.cpuPercent,
        memory: s.memoryMb,
        errorRate: s.errorRate
      }))
    });
  }

  async getTimeSeries(req, res) {
    const { metric = 'all', limit = 50 } = req.query;
    const metricTable = database.getTable('metrics');
    const records = metricTable.find({}, { limit: parseInt(limit, 10), sort: { _createdAt: -1 } }).data;

    res.success({
      metric,
      data: records.reverse()
    });
  }

  async getReports(req, res) {
    res.success({
      reports: [
        { id: 'rep_001', name: 'Cluster Latency Distribution (P50, P90, P99)', generatedAt: new Date().toISOString(), status: 'READY' },
        { id: 'rep_002', name: 'Microservice Error Budget & SLA Burn Rate', generatedAt: new Date(Date.now() - 3600000).toISOString(), status: 'READY' },
        { id: 'rep_003', name: 'Task Worker Throughput and Concurrency Report', generatedAt: new Date(Date.now() - 7200000).toISOString(), status: 'READY' }
      ]
    });
  }
}

module.exports = new AnalyticsController();
