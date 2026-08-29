/**
 * NEXUSDIST Monitoring Microservice Server (Port 4006)
 */

const { MicroServiceServer } = require('../../shared/http');
const { PORTS } = require('../../shared/config/ports');
const monitoringRoutes = require('./routes/monitoring-routes');
const syntheticLoadGenerator = require('./services/synthetic-load-generator');
const createTracingMiddleware = require('../../shared/middleware/tracer-mw');
const { MetricsMiddleware } = require('../../shared/middleware');
const DiscoveryClient = require('../../shared/service-discovery/discovery-client');
const { ServiceStatus } = require('../../shared/constants/service-status');
const { raftCluster } = require('../../shared/consensus/raft-cluster');

const SERVICE_NAME = 'monitoring-service';
const PORT = PORTS.MONITORING_SERVICE || 4006;

const server = new MicroServiceServer(SERVICE_NAME, { port: PORT });
const metrics = new MetricsMiddleware(SERVICE_NAME);

// Middleware
server.use(createTracingMiddleware(SERVICE_NAME));
server.use(metrics.middleware());

// Health & Metrics
server.get('/health', (req, res) => {
  res.success({
    status: ServiceStatus.HEALTHY,
    service: SERVICE_NAME,
    uptime: process.uptime(),
    memoryMb: Math.round(process.memoryUsage().heapUsed / (1024 * 1024))
  });
});

server.get('/metrics', (req, res) => {
  res.success(metrics.getMetrics());
});

// Mount routes
server.use('/monitoring', monitoringRoutes);

// Auto-register with Service Discovery
const discoveryClient = new DiscoveryClient(SERVICE_NAME, {
  port: PORT,
  tags: ['monitoring', 'telemetry', 'alerts', 'chaos', 'prometheus'],
  metadata: { version: '1.5.0' }
});

if (require.main === module) {
  server.listen(PORT).then(() => {
    discoveryClient.register();
    syntheticLoadGenerator.start();
    raftCluster.start();
  });

  process.on('SIGTERM', () => {
    discoveryClient.deregister();
    syntheticLoadGenerator.stop();
    raftCluster.stop();
    server.close().then(() => process.exit(0));
  });
}

module.exports = { server, discoveryClient };
