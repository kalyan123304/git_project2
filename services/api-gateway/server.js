/**
 * NEXUSDIST API Gateway & Frontend Host Server (Port 4000)
 * Central entry point for all client traffic, reverse proxy routing, WebSockets, and static UI
 */

const path = require('path');
const { MicroServiceServer, StaticFileServer } = require('../../shared/http');
const { PORTS } = require('../../shared/config/ports');
const routingEngine = require('./services/routing-engine');
const proxyService = require('./services/proxy-service');
const websocketGateway = require('./services/websocket-gateway');
const gatewayRoutes = require('./routes/gateway-routes');
const createTracingMiddleware = require('../../shared/middleware/tracer-mw');
const { MetricsMiddleware, RateLimiterMiddleware } = require('../../shared/middleware');
const DiscoveryClient = require('../../shared/service-discovery/discovery-client');
const { ServiceStatus } = require('../../shared/constants/service-status');
const DataSeeder = require('../../database/seeders/seed-generator');

const SERVICE_NAME = 'api-gateway';
const PORT = PORTS.API_GATEWAY || 4000;

const server = new MicroServiceServer(SERVICE_NAME, { port: PORT });
const metrics = new MetricsMiddleware(SERVICE_NAME);
const rateLimiter = new RateLimiterMiddleware({ capacity: 500, refillRate: 100 });
const staticServer = new StaticFileServer(path.join(__dirname, '../../frontend'));

// 1. Tracing & Metrics & Rate Limiting
server.use(createTracingMiddleware(SERVICE_NAME));
server.use(metrics.middleware());
server.use(rateLimiter.middleware());

// 2. Gateway Internal Management Routes
server.use('/gateway', gatewayRoutes);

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

// 3. Dynamic Reverse Proxy Middleware for /api/*
server.use(async (req, res, next) => {
  if (req.path.startsWith('/api/')) {
    const matched = routingEngine.matchRoute(req.path);
    if (matched) {
      return await proxyService.forward(req, res, matched);
    }
    return res.error(`No microservice route configured for ${req.path}`, 404, 'ERR_ROUTE_NOT_FOUND');
  }
  next();
});

// 4. Static Frontend UI Serving
server.use((req, res, next) => {
  const served = staticServer.serve(req, res);
  if (!served) {
    // If not static and not API, fallback to index.html for SPA / general routing
    req.path = '/index.html';
    const fallbackServed = staticServer.serve(req, res);
    if (!fallbackServed) {
      res.error('Not Found', 404);
    }
  }
});

// Auto-register with Service Discovery
const discoveryClient = new DiscoveryClient(SERVICE_NAME, {
  port: PORT,
  tags: ['gateway', 'proxy', 'websocket', 'frontend'],
  metadata: { version: '1.4.2' }
});

if (require.main === module) {
  // Auto-seed in-memory database on bootstrap
  DataSeeder.seedAll();

  server.listen(PORT).then((httpServer) => {
    discoveryClient.register();
    websocketGateway.attach(httpServer);
  });

  process.on('SIGTERM', () => {
    discoveryClient.deregister();
    server.close().then(() => process.exit(0));
  });
}

module.exports = { server, discoveryClient, websocketGateway };
