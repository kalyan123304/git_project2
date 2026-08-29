/**
 * NEXUSDIST Task Service - Complete Routes Definition
 * Mounts Task Processing, DAG Workflows, Cron Scheduling, and Worker Pool Autoscaling.
 */

'use strict';

const { Router } = require('../../../shared/http');
const taskController = require('../controllers/task-controller');
const WorkflowController = require('../controllers/workflow-controller');
const CronController = require('../controllers/cron-controller');
const autoscaler = require('../controllers/autoscaling-controller');

const router = new Router();

// 1. Core Task CRUD & Execution
router.get('/', (req, res) => taskController.listTasks(req, res));
router.get('/stats', (req, res) => taskController.getTaskStats(req, res));
router.get('/queue', (req, res) => taskController.getQueueState(req, res));
router.get('/workers', (req, res) => taskController.getWorkers(req, res));
router.get('/:id', (req, res) => taskController.getTaskById(req, res));
router.post('/', (req, res) => taskController.createTask(req, res));
router.post('/:id/retry', (req, res) => taskController.retryTask(req, res));
router.post('/:id/cancel', (req, res) => taskController.cancelTask(req, res));
router.post('/workers/scale', (req, res) => taskController.scaleWorkers(req, res));

// 2. DAG Workflow Engine Endpoints
router.get('/workflows/templates', (req, res) => WorkflowController.listTemplates(req, res));
router.post('/workflows/templates', (req, res) => WorkflowController.createTemplate(req, res));
router.post('/workflows/execute', (req, res) => WorkflowController.executeWorkflow(req, res));
router.get('/workflows/runs', (req, res) => WorkflowController.listRuns(req, res));
router.get('/workflows/runs/:runId', (req, res) => WorkflowController.getRunStatus(req, res));

// 3. Distributed Cron Scheduled Jobs Endpoints
router.get('/cron/jobs', (req, res) => CronController.listJobs(req, res));
router.post('/cron/jobs', (req, res) => CronController.scheduleJob(req, res));
router.post('/cron/jobs/:jobId/trigger', (req, res) => CronController.triggerJob(req, res));
router.delete('/cron/jobs/:jobId', (req, res) => CronController.deleteJob(req, res));

// 4. Autoscaling Endpoints
router.get('/autoscaler/status', (req, res) => autoscaler.getStatus(req, res));
router.post('/autoscaler/configure', (req, res) => autoscaler.configure(req, res));

module.exports = router;
