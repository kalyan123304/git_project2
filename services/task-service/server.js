/**
 * NEXUSDIST Distributed Task Microservice Server (Port 4003)
 */

const { MicroServiceServer } = require('../../shared/http');
const { PORTS } = require('../../shared/config/ports');
const taskRoutes = require('./routes/task-routes');
const createTracingMiddleware = require('../../shared/middleware/tracer-mw');
const { MetricsMiddleware } = require('../../shared/middleware');
const DiscoveryClient = require('../../shared/service-discovery/discovery-client');
const { ServiceStatus } = require('../../shared/constants/service-status');

const SERVICE_NAME = 'task-service';
const PORT = PORTS.TASK_SERVICE || 4003;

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
server.use('/tasks', taskRoutes);

// Auto-register with Service Discovery
const discoveryClient = new DiscoveryClient(SERVICE_NAME, {
  port: PORT,
  tags: ['tasks', 'workers', 'dag', 'scheduler'],
  metadata: { version: '2.0.1' }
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
