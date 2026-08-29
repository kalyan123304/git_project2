/**
 * NEXUSDIST Analytics Microservice Server (Port 4005)
 */

const { MicroServiceServer } = require('../../shared/http');
const { PORTS } = require('../../shared/config/ports');
const analyticsRoutes = require('./routes/analytics-routes');
const createTracingMiddleware = require('../../shared/middleware/tracer-mw');
const { MetricsMiddleware } = require('../../shared/middleware');
const DiscoveryClient = require('../../shared/service-discovery/discovery-client');
const { ServiceStatus } = require('../../shared/constants/service-status');

const SERVICE_NAME = 'analytics-service';
const PORT = PORTS.ANALYTICS_SERVICE || 4005;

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
server.use('/analytics', analyticsRoutes);

// Auto-register with Service Discovery
const discoveryClient = new DiscoveryClient(SERVICE_NAME, {
  port: PORT,
  tags: ['analytics', 'metrics', 'timeseries', 'reports'],
  metadata: { version: '1.3.4' }
});

if (require.main === module) {
  server.listen(PORT).then(() => {
    discoveryClient.register();
  });

  process.on('SIGTERM', () => {
    discoveryClient.deregister();
    server.close().then(() => process.exit(0));
  });
}

module.exports = { server, discoveryClient };
