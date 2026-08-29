/**
 * NEXUSDIST API Gateway - WebSocket Event Stream Gateway
 * Connects the backend distributed event bus and metrics streams to frontend WebSocket clients
 */

const { WebSocketServer } = require('../../../shared/http');
const { eventBus } = require('../../../shared/events/event-bus');
const { getLogger } = require('../../../shared/utils/logger');
const { traceStore } = require('../../../shared/tracing/trace-store');
const { getTracer } = require('../../../shared/tracing/tracer');

class WebSocketGateway {
  constructor() {
    this.wsServer = null;
    this.logger = getLogger('gateway:websocket');
  }

  attach(httpServer) {
    this.wsServer = new WebSocketServer(httpServer);
    this.logger.info('WebSocket Event Gateway attached to HTTP server');

    // Pipe distributed event bus to connected WebSocket clients
    eventBus.subscribe('*', (event) => {
      if (this.wsServer) {
        this.wsServer.broadcast('CLUSTER_EVENT', event);
      }
    });

    // Ingest traces and broadcast live spans
    const allServices = ['api-gateway', 'auth-service', 'user-service', 'task-service', 'notification-service', 'analytics-service', 'monitoring-service'];
    for (const svc of allServices) {
      const tracer = getTracer(svc);
      tracer.onSpanEnded((span) => {
        traceStore.ingestSpan(span);
        if (this.wsServer) {
          this.wsServer.broadcast('TRACE_SPAN', span);
        }
      });
    }
  }

  broadcastTelemetry(telemetry) {
    if (this.wsServer) {
      this.wsServer.broadcast('TELEMETRY_UPDATE', telemetry);
    }
  }
}

module.exports = new WebSocketGateway();
