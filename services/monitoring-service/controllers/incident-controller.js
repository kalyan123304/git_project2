/**
 * NEXUSDIST - Incident Management & Post-Mortem Forensics Controller
 * Coordinates incident lifecycle (OPEN -> TRIAGED -> MITIGATING -> RESOLVED -> CLOSED),
 * tracks commander assignments, chronological incident timelines, and automated RCA post-mortems.
 */

'use strict';

const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('monitoring:incident-controller');

// In-Memory Incident Store
const incidents = new Map([
  ['inc_901', {
    id: 'inc_901',
    title: 'Intermittent Latency Spike on API Gateway Upstream Proxy',
    severity: 'P2', // P1 (Critical Outage), P2 (Degraded), P3 (Minor), P4 (Informational)
    status: 'RESOLVED',
    commanderId: 'usr_admin',
    affectedServices: ['api-gateway', 'task-service'],
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    resolvedAt: new Date(Date.now() - 3600000).toISOString(),
    durationMinutes: 60,
    timeline: [
      { timestamp: new Date(Date.now() - 7200000).toISOString(), event: 'Automated alert triggered: p99 latency > 800ms' },
      { timestamp: new Date(Date.now() - 6600000).toISOString(), event: 'Incident Commander assigned: usr_admin' },
      { timestamp: new Date(Date.now() - 5400000).toISOString(), event: 'Identified bottleneck in worker thread pool backlog' },
      { timestamp: new Date(Date.now() - 4200000).toISOString(), event: 'Scaled worker pool from 4 to 8 instances' },
      { timestamp: new Date(Date.now() - 3600000).toISOString(), event: 'Telemetry stabilized at 45ms. Incident RESOLVED.' }
    ],
    rootCause: 'Worker thread pool exhaustion during burst batch task ingestion.',
    preventativeActions: ['Configure dynamic autoscaler with lower queue depth threshold']
  }]
]);

class IncidentController {
  /**
   * GET /incidents
   */
  static async listIncidents(req, res) {
    const { status, severity } = req.query;
    let list = Array.from(incidents.values());

    if (status) list = list.filter(i => i.status === status);
    if (severity) list = list.filter(i => i.severity === severity);

    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return res.success({
      total: list.length,
      openIncidents: list.filter(i => i.status !== 'RESOLVED' && i.status !== 'CLOSED').length,
      incidents: list
    });
  }

  /**
   * POST /incidents
   * Create new Incident
   */
  static async createIncident(req, res) {
    try {
      const { title, severity = 'P2', commanderId, affectedServices = [], rootCause } = req.body;
      if (!title) return res.error('Incident title is required', 400);

      const id = prefixedId('inc');
      const incident = {
        id,
        title,
        severity,
        status: 'OPEN',
        commanderId: commanderId || 'usr_admin',
        affectedServices,
        createdAt: new Date().toISOString(),
        resolvedAt: null,
        durationMinutes: null,
        timeline: [
          { timestamp: new Date().toISOString(), event: `Incident opened with severity ${severity}` }
        ],
        rootCause: rootCause || 'Investigating root cause...',
        preventativeActions: []
      };

      incidents.set(id, incident);
      logger.warn(`CRITICAL INCIDENT OPENED: ${title} (${id}) [${severity}]`);

      return res.success(incident, 201);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /incidents/:id/timeline
   * Add timeline event
   */
  static async addTimelineEvent(req, res) {
    try {
      const { id } = req.params;
      const { event } = req.body;
      const inc = incidents.get(id);
      if (!inc) return res.error('Incident not found', 404);

      const entry = { timestamp: new Date().toISOString(), event };
      inc.timeline.push(entry);

      return res.success(inc);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /incidents/:id/resolve
   * Resolve incident
   */
  static async resolveIncident(req, res) {
    try {
      const { id } = req.params;
      const { rootCause, preventativeActions = [] } = req.body;
      const inc = incidents.get(id);
      if (!inc) return res.error('Incident not found', 404);

      inc.status = 'RESOLVED';
      inc.resolvedAt = new Date().toISOString();
      inc.durationMinutes = Math.round((new Date(inc.resolvedAt).getTime() - new Date(inc.createdAt).getTime()) / 60000);
      if (rootCause) inc.rootCause = rootCause;
      if (preventativeActions.length > 0) inc.preventativeActions = preventativeActions;

      inc.timeline.push({ timestamp: inc.resolvedAt, event: 'Incident officially marked as RESOLVED' });
      logger.info(`Incident ${id} marked RESOLVED (duration: ${inc.durationMinutes}m)`);

      return res.success(inc);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = IncidentController;
