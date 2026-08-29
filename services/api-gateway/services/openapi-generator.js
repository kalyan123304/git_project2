/**
 * NEXUSDIST - Automated OpenAPI 3.0 Specification Generator
 * Documents all REST endpoints, request/response schemas, JWT/API-Key security schemes,
 * and service routing catalogs for the entire distributed microservice mesh.
 */

'use strict';

class OpenAPIGenerator {
  static getSpec() {
    return {
      openapi: '3.0.3',
      info: {
        title: 'NEXUSDIST – Enterprise Distributed Systems Platform API',
        version: '1.4.2',
        description: 'Comprehensive REST API documentation for the NEXUSDIST microservice mesh including Auth, Users, Tasks, Notifications, Analytics, Monitoring, and Consensus subsystems.',
        contact: { name: 'NEXUSDIST Engineering Team', email: 'dev@nexusdist.internal' }
      },
      servers: [
        { url: 'http://localhost:3000', description: 'Local Cluster Gateway' },
        { url: 'http://localhost:4000', description: 'Direct API Gateway Port' }
      ],
      tags: [
        { name: 'Authentication', description: 'JWT login, MFA, sessions, OAuth2 & OIDC' },
        { name: 'Users & Teams', description: 'User management, RBAC roles, multi-tenant organizations' },
        { name: 'Distributed Tasks', description: 'Priority tasks, worker pool, DAG workflows, and Cron jobs' },
        { name: 'Notifications', description: 'Multi-channel dispatch (Email, SMS, Webhooks, Slack) & templates' },
        { name: 'Analytics', description: 'Real-time telemetry, p99 percentiles, SLOs & error budgets' },
        { name: 'Monitoring & Chaos', description: 'Cluster health, Prometheus scraping, and Chaos Engineering' },
        { name: 'Gateway', description: 'Reverse proxy routing, load balancing, and distributed traces' }
      ],
      paths: {
        '/api/auth/login': {
          post: {
            tags: ['Authentication'],
            summary: 'Authenticate with email & password',
            requestBody: {
              required: true,
              content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } }
            },
            responses: {
              200: { description: 'Authenticated successfully', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
              401: { description: 'Invalid credentials' }
            }
          }
        },
        '/api/tasks': {
          get: {
            tags: ['Distributed Tasks'],
            summary: 'List distributed tasks with status/priority filtering',
            responses: { 200: { description: 'List of tasks' } }
          },
          post: {
            tags: ['Distributed Tasks'],
            summary: 'Enqueue new distributed task',
            requestBody: {
              required: true,
              content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateTaskRequest' } } }
            },
            responses: { 201: { description: 'Task queued successfully' } }
          }
        },
        '/api/analytics/percentiles': {
          get: {
            tags: ['Analytics'],
            summary: 'Retrieve p50, p90, p95, p99, p99.9 latency percentiles',
            responses: { 200: { description: 'Percentile metrics breakdown' } }
          }
        },
        '/api/monitoring/chaos/experiments/run': {
          post: {
            tags: ['Monitoring & Chaos'],
            summary: 'Inject chaos fault (latency, packet loss, crash, partition)',
            responses: { 202: { description: 'Chaos fault active' } }
          }
        }
      },
      components: {
        securitySchemes: {
          BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' }
        },
        schemas: {
          LoginRequest: {
            type: 'object',
            required: ['email', 'password'],
            properties: {
              email: { type: 'string', format: 'email', example: 'admin@nexusdist.internal' },
              password: { type: 'string', format: 'password', example: 'Admin@123456' }
            }
          },
          AuthResponse: {
            type: 'object',
            properties: {
              user: { type: 'object' },
              token: { type: 'string' },
              refreshToken: { type: 'string' }
            }
          },
          CreateTaskRequest: {
            type: 'object',
            required: ['title', 'type'],
            properties: {
              title: { type: 'string', example: 'Process Payment Batch' },
              type: { type: 'string', example: 'PAYMENT_PROCESSING' },
              priority: { type: 'string', enum: ['LOW', 'NORMAL', 'HIGH', 'CRITICAL'], default: 'NORMAL' },
              payload: { type: 'object' }
            }
          }
        }
      }
    };
  }
}

module.exports = OpenAPIGenerator;
