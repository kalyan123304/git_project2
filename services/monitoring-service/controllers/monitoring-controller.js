/**
 * NEXUSDIST Monitoring Service - Controller
 * Exposes service health, alerts management, chaos injection triggers, and Prometheus metrics
 */

const { database } = require('../../../database');
const { serviceRegistry } = require('../../../shared/service-discovery/service-registry');
const { circuitBreakerManager } = require('../../../shared/circuit-breaker/circuit-breaker-manager');
const { raftCluster } = require('../../../shared/consensus/raft-cluster');
const chaosEngine = require('../services/chaos-engine');
const { NotFoundError } = require('../../../shared/constants/errors');
const { AlertStatus } = require('../../../shared/constants/alert-severity');

class MonitoringController {
  async getClusterHealth(req, res) {
    const services = serviceRegistry.getAllServices();
    const breakers = circuitBreakerManager.getAllSnapshots();
    const raft = raftCluster.getClusterSnapshot();
    const chaos = chaosEngine.getActiveFaults();

    res.success({
      timestamp: new Date().toISOString(),
      services,
      circuitBreakers: breakers,
      consensusCluster: raft,
      activeChaosFaults: chaos
    });
  }

  async listAlerts(req, res) {
    const { status = null, severity = null, limit = 50 } = req.query;
    const alertTable = database.getTable('alerts');

    const predicate = (a) => {
      if (status && a.status !== status.toUpperCase()) return false;
      if (severity && a.severity !== severity.toUpperCase()) return false;
      return true;
    };

    const alerts = alertTable.find(predicate, { limit: parseInt(limit, 10), sort: { _createdAt: -1 } });
    res.success({
      alerts: alerts.data,
      total: alerts.total
    });
  }

  async acknowledgeAlert(req, res) {
    const { id } = req.params;
    const alertTable = database.getTable('alerts');
    const alert = alertTable.findById(id);

    if (!alert) throw new NotFoundError('Alert', id);

    const updated = alertTable.update(id, {
      status: AlertStatus.ACKNOWLEDGED,
      acknowledgedBy: req.user?.username || 'admin',
      acknowledgedAt: new Date().toISOString()
    });

    res.success(updated, 200, { message: 'Alert acknowledged' });
  }

  async resolveAlert(req, res) {
    const { id } = req.params;
    const alertTable = database.getTable('alerts');
    const alert = alertTable.findById(id);

    if (!alert) throw new NotFoundError('Alert', id);

    const updated = alertTable.update(id, {
      status: AlertStatus.RESOLVED,
      resolvedAt: new Date().toISOString()
    });

    res.success(updated, 200, { message: 'Alert resolved' });
  }

  async triggerChaos(req, res) {
    const { type, serviceName = 'api-gateway', latencyMs = 2000, durationSec = 30 } = req.body;

    let result = null;
    switch (type) {
      case 'LATENCY':
        result = chaosEngine.injectLatency(serviceName, latencyMs, durationSec);
        break;
      case 'SERVICE_CRASH':
        result = chaosEngine.simulateServiceCrash(serviceName);
        break;
      case 'CIRCUIT_TRIP':
        result = chaosEngine.tripCircuitBreaker(serviceName);
        break;
      case 'CIRCUIT_RESET':
        result = chaosEngine.resetCircuitBreaker(serviceName);
        break;
      case 'RAFT_PARTITION':
        result = chaosEngine.simulateRaftPartition();
        break;
      default:
        result = chaosEngine.simulateServiceCrash(serviceName);
    }

    res.success({ action: type, result }, 200, { message: `Chaos test '${type}' initiated` });
  }

  async getPrometheusMetrics(req, res) {
    const metricTable = database.getTable('metrics');
    const lastMetric = metricTable.find({}, { limit: 1, sort: { _createdAt: -1 } }).data[0] || {};

    const prometheusFormat = [
      `# HELP nexusdist_cluster_cpu_percent Overall cluster CPU usage percentage`,
      `# TYPE nexusdist_cluster_cpu_percent gauge`,
      `nexusdist_cluster_cpu_percent ${lastMetric.cpuUsage || 25}`,
      ``,
      `# HELP nexusdist_cluster_memory_mb Overall cluster memory consumption`,
      `# TYPE nexusdist_cluster_memory_mb gauge`,
      `nexusdist_cluster_memory_mb ${lastMetric.memoryUsage || 128}`,
      ``,
      `# HELP nexusdist_http_requests_total Total HTTP requests handled by cluster`,
      `# TYPE nexusdist_http_requests_total counter`,
      `nexusdist_http_requests_total ${lastMetric.requestRate || 500}`,
      ``,
      `# HELP nexusdist_error_rate_percent Cluster error rate percentage`,
      `# TYPE nexusdist_error_rate_percent gauge`,
      `nexusdist_error_rate_percent ${lastMetric.errorRate || 0.1}`
    ].join('\n');

    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    res.end(prometheusFormat);
  }
}

module.exports = new MonitoringController();
