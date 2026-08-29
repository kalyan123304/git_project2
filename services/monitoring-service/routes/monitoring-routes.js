/**
 * NEXUSDIST Monitoring Service - Complete Routes Definition
 * Mounts Cluster Telemetry, Chaos Engineering Studio, Incident Management, and Alert Policies.
 */

'use strict';

const { Router } = require('../../../shared/http');
const monitoringController = require('../controllers/monitoring-controller');
const ChaosStudioController = require('../controllers/chaos-studio-controller');
const IncidentController = require('../controllers/incident-controller');
const AlertPolicyController = require('../controllers/alert-policy-controller');

const router = new Router();

// 1. Cluster Telemetry & Health
router.get('/health', (req, res) => monitoringController.getClusterHealth(req, res));
router.get('/metrics', (req, res) => monitoringController.getMetrics(req, res));
router.get('/alerts', (req, res) => monitoringController.getAlerts(req, res));
router.post('/alerts/:id/resolve', (req, res) => monitoringController.resolveAlert(req, res));
router.post('/simulate/load', (req, res) => monitoringController.simulateLoad(req, res));
router.post('/simulate/failure', (req, res) => monitoringController.simulateFailure(req, res));
router.post('/simulate/recover', (req, res) => monitoringController.simulateRecovery(req, res));

// 2. Chaos Engineering Studio
router.get('/chaos/scenarios', (req, res) => ChaosStudioController.listScenarios(req, res));
router.post('/chaos/experiments/run', (req, res) => ChaosStudioController.runExperiment(req, res));
router.get('/chaos/experiments', (req, res) => ChaosStudioController.listExperiments(req, res));
router.post('/chaos/clear', (req, res) => ChaosStudioController.clearAll(req, res));

// 3. Incident Management & Post-Mortems
router.get('/incidents', (req, res) => IncidentController.listIncidents(req, res));
router.post('/incidents', (req, res) => IncidentController.createIncident(req, res));
router.post('/incidents/:id/timeline', (req, res) => IncidentController.addTimelineEvent(req, res));
router.post('/incidents/:id/resolve', (req, res) => IncidentController.resolveIncident(req, res));

// 4. Alert Policies & Threshold Rules
router.get('/alert-policies/rules', (req, res) => AlertPolicyController.listRules(req, res));
router.post('/alert-policies/rules', (req, res) => AlertPolicyController.createRule(req, res));
router.delete('/alert-policies/rules/:id', (req, res) => AlertPolicyController.deleteRule(req, res));

module.exports = router;
