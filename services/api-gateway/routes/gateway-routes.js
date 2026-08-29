/**
 * NEXUSDIST API Gateway - Admin, System & OpenAPI Routes
 */

'use strict';

const { Router } = require('../../../shared/http');
const routingEngine = require('../services/routing-engine');
const OpenAPIGenerator = require('../services/openapi-generator');
const { serviceRegistry } = require('../../../shared/service-discovery/service-registry');
const { circuitBreakerManager } = require('../../../shared/circuit-breaker/circuit-breaker-manager');
const { messageBroker } = require('../../../shared/message-queue');
const { traceStore } = require('../../../shared/tracing/trace-store');
const { eventBus } = require('../../../shared/events/event-bus');
const { database } = require('../../../database');
const AuthGuard = require('../../../shared/middleware/auth-guard');

const router = new Router();

// OpenAPI Specification JSON & Documentation
router.get('/openapi.json', (req, res) => {
  res.json(OpenAPIGenerator.getSpec());
});

router.get('/docs', (req, res) => {
  const spec = OpenAPIGenerator.getSpec();
  res.success({
    title: spec.info.title,
    version: spec.info.version,
    description: spec.info.description,
    tagsCount: spec.tags.length,
    endpointsCount: Object.keys(spec.paths).length,
    specUri: '/gateway/openapi.json'
  });
});

// Gateway routes & topology summary
router.get('/routes', (req, res) => {
  res.success({
    routes: routingEngine.getRouteTableSnapshot(),
    currentAlgorithm: routingEngine.currentAlgorithm
  });
});

// Configure Load Balancer algorithm
router.post('/algorithm', AuthGuard.authenticate(), (req, res) => {
  const { algorithm } = req.body;
  if (!algorithm) return res.error('Algorithm string required', 400);
  routingEngine.setAlgorithm(algorithm.toUpperCase());
  res.success({ algorithm: routingEngine.currentAlgorithm }, 200, { message: 'Algorithm updated' });
});

// Centralized Traces Query
router.get('/traces', (req, res) => {
  const { serviceName, hasError, minDurationMs, limit = 50, offset = 0 } = req.query;
  const result = traceStore.queryTraces({
    serviceName,
    hasError: hasError === 'true' ? true : hasError === 'false' ? false : null,
    minDurationMs: parseInt(minDurationMs, 10) || 0,
    limit: parseInt(limit, 10),
    offset: parseInt(offset, 10)
  });
  res.success(result);
});

router.get('/traces/:traceId', (req, res) => {
  const { traceId } = req.params;
  const trace = traceStore.getTrace(traceId);
  if (!trace) return res.error('Trace not found', 404);
  res.success(trace);
});

// Centralized Logs Stream
router.get('/logs', (req, res) => {
  const { service, level, limit = 100 } = req.query;
  const logTable = database.getTable('logs');
  const predicate = (l) => {
    if (service && l.service !== service) return false;
    if (level && l.level !== level.toUpperCase()) return false;
    return true;
  };
  const logs = logTable.find(predicate, { limit: parseInt(limit, 10), sort: { _createdAt: -1 } });
  res.success({ logs: logs.data, total: logs.total });
});

// Centralized Message Queues Overview
router.get('/queues', (req, res) => {
  res.success(messageBroker.getBrokerOverview());
});

// Centralized Events Query
router.get('/events', (req, res) => {
  const { name, category, limit = 50 } = req.query;
  res.success(eventBus.getEvents({ eventName: name, category, limit: parseInt(limit, 10) }));
});

router.post('/events/:id/replay', AuthGuard.authenticate(), async (req, res) => {
  const { id } = req.params;
  const event = await eventBus.replayEvent(id);
  if (!event) return res.error('Event not found for replay', 404);
  res.success(event, 200, { message: 'Event replayed successfully' });
});

// Database Management Info
router.get('/database/stats', AuthGuard.authenticate(), (req, res) => {
  res.success(database.getStats());
});

router.get('/database/queries', AuthGuard.authenticate(), (req, res) => {
  res.success({ queryLogs: database.getQueryLogs(50) });
});

module.exports = router;
