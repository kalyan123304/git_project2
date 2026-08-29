/**
 * NEXUSDIST - Distributed DAG Workflow Execution Controller
 * Manages complex multi-stage distributed workflows with dependency graphs,
 * parallel execution branches, condition gates, and workflow state persistence.
 */

'use strict';

const DAGWorkflowEngine = require('../services/dag-engine');
const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('task:workflow-controller');

// In-Memory Workflow Templates & Instances Store
const workflowTemplates = new Map([
  ['wf_etl_pipeline', {
    id: 'wf_etl_pipeline',
    name: 'Distributed ETL Data Ingestion Pipeline',
    description: 'Extracts data from 3 sources in parallel, transforms, validates, and loads to database.',
    nodes: [
      { id: 'extract_db', name: 'Extract Postgres DB', dependsOn: [], action: 'extract_sql', timeoutMs: 5000 },
      { id: 'extract_api', name: 'Extract REST API Feeds', dependsOn: [], action: 'fetch_http', timeoutMs: 4000 },
      { id: 'extract_logs', name: 'Extract S3 Logs', dependsOn: [], action: 'read_s3', timeoutMs: 6000 },
      { id: 'transform_cleanse', name: 'Data Cleansing & Deduplication', dependsOn: ['extract_db', 'extract_api', 'extract_logs'], action: 'cleanse_data', timeoutMs: 8000 },
      { id: 'validate_schema', name: 'Schema & Quality Validation', dependsOn: ['transform_cleanse'], action: 'validate_schema', timeoutMs: 3000 },
      { id: 'load_warehouse', name: 'Bulk Load to Analytics Warehouse', dependsOn: ['validate_schema'], action: 'bulk_insert', timeoutMs: 7000 },
      { id: 'notify_completion', name: 'Send Slack Notification', dependsOn: ['load_warehouse'], action: 'send_webhook', timeoutMs: 2000 }
    ],
    createdAt: new Date().toISOString()
  }]
]);

const activeWorkflowRuns = new Map(); // runId -> WorkflowRunInstance

class WorkflowController {
  /**
   * GET /workflows/templates
   */
  static async listTemplates(req, res) {
    return res.success({
      total: workflowTemplates.size,
      templates: Array.from(workflowTemplates.values())
    });
  }

  /**
   * POST /workflows/templates
   * Create custom DAG workflow template
   */
  static async createTemplate(req, res) {
    try {
      const { name, description, nodes = [] } = req.body;
      if (!name || nodes.length === 0) {
        return res.error('Workflow name and at least one node are required', 400);
      }

      const id = prefixedId('wf_tmpl');
      const template = {
        id,
        name,
        description: description || '',
        nodes,
        createdAt: new Date().toISOString()
      };

      workflowTemplates.set(id, template);
      logger.info(`Registered workflow template '${name}' (${id}) with ${nodes.length} nodes`);

      return res.success(template, 201);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /workflows/execute
   * Trigger DAG workflow run
   */
  static async executeWorkflow(req, res) {
    try {
      const { templateId, customNodes, initialPayload = {} } = req.body;

      let nodes = customNodes;
      let templateName = 'Custom Workflow';

      if (templateId) {
        const tmpl = workflowTemplates.get(templateId);
        if (!tmpl) return res.error('Workflow template not found', 404);
        nodes = tmpl.nodes;
        templateName = tmpl.name;
      }

      if (!nodes || nodes.length === 0) {
        return res.error('Workflow nodes are required', 400);
      }

      const runId = prefixedId('wfrun');
      const engine = new DAGWorkflowEngine(runId, nodes);

      const runRecord = {
        runId,
        templateId: templateId || null,
        name: templateName,
        status: 'RUNNING',
        startedAt: new Date().toISOString(),
        completedAt: null,
        nodes: nodes.map(n => ({ ...n, status: 'PENDING', result: null })),
        initialPayload
      };

      activeWorkflowRuns.set(runId, runRecord);
      logger.info(`Triggered workflow run ${runId} ('${templateName}')`);

      // Run asynchronously
      setImmediate(async () => {
        try {
          const result = await engine.run(initialPayload);
          runRecord.status = 'COMPLETED';
          runRecord.completedAt = new Date().toISOString();
          runRecord.results = result;
          logger.info(`Workflow run ${runId} COMPLETED successfully`);
        } catch (err) {
          runRecord.status = 'FAILED';
          runRecord.completedAt = new Date().toISOString();
          runRecord.error = err.message;
          logger.error(`Workflow run ${runId} FAILED: ${err.message}`);
        }
      });

      return res.success({
        runId,
        name: templateName,
        status: 'RUNNING',
        nodeCount: nodes.length,
        message: 'Workflow execution dispatched in background'
      }, 202);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * GET /workflows/runs
   */
  static async listRuns(req, res) {
    const runs = Array.from(activeWorkflowRuns.values())
      .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));

    return res.success({
      total: runs.length,
      runs
    });
  }

  /**
   * GET /workflows/runs/:runId
   */
  static async getRunStatus(req, res) {
    const { runId } = req.params;
    const run = activeWorkflowRuns.get(runId);
    if (!run) return res.error('Workflow run not found', 404);

    return res.success(run);
  }
}

module.exports = WorkflowController;
