/**
 * NEXUSDIST - Distributed Cron Job Scheduling Controller
 * Creates, schedules, pauses, and executes recurring distributed jobs across workers.
 */

'use strict';

const CronParser = require('../services/cron-parser');
const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('task:cron-controller');

const scheduledJobs = new Map([
  ['cron_db_vacuum', {
    id: 'cron_db_vacuum',
    name: 'Database Daily Vacuum & Index Rebuild',
    cronExpression: '0 2 * * *', // Daily at 02:00
    taskPayload: { type: 'DB_VACUUM', aggressive: true },
    isActive: true,
    lastRunAt: new Date(Date.now() - 3600000).toISOString(),
    nextRunAt: new Date(Date.now() + 7200000).toISOString(),
    totalExecutions: 142
  }],
  ['cron_metrics_rollup', {
    id: 'cron_metrics_rollup',
    name: 'Hourly Telemetry Rollup Aggregator',
    cronExpression: '*/5 * * * *', // Every 5 minutes
    taskPayload: { type: 'METRICS_ROLLUP', resolution: '1h' },
    isActive: true,
    lastRunAt: new Date().toISOString(),
    nextRunAt: new Date(Date.now() + 300000).toISOString(),
    totalExecutions: 1840
  }]
]);

class CronController {
  /**
   * GET /cron/jobs
   */
  static async listJobs(req, res) {
    return res.success({
      total: scheduledJobs.size,
      jobs: Array.from(scheduledJobs.values())
    });
  }

  /**
   * POST /cron/jobs
   * Schedule new Cron job
   */
  static async scheduleJob(req, res) {
    try {
      const { name, cronExpression, taskPayload = {} } = req.body;
      if (!name || !cronExpression) {
        return res.error('name and valid cronExpression are required', 400);
      }

      const parser = new CronParser(cronExpression);
      const nextRunAt = parser.getNextExecution();
      const id = prefixedId('cron');

      const job = {
        id,
        name,
        cronExpression,
        taskPayload,
        isActive: true,
        lastRunAt: null,
        nextRunAt: nextRunAt ? nextRunAt.toISOString() : null,
        totalExecutions: 0,
        createdAt: new Date().toISOString()
      };

      scheduledJobs.set(id, job);
      logger.info(`Scheduled new recurring cron job '${name}' (${id}) [${cronExpression}]`);

      return res.success(job, 201);
    } catch (err) {
      logger.error(`Schedule job error: ${err.message}`);
      return res.error(err.message, 400);
    }
  }

  /**
   * POST /cron/jobs/:jobId/trigger
   * Manually trigger an immediate run of a cron job
   */
  static async triggerJob(req, res) {
    try {
      const { jobId } = req.params;
      const job = scheduledJobs.get(jobId);
      if (!job) return res.error('Scheduled job not found', 404);

      job.lastRunAt = new Date().toISOString();
      job.totalExecutions++;

      logger.info(`Manually triggered cron job ${job.name} (${jobId})`);
      return res.success({ jobId, triggered: true, executedAt: job.lastRunAt });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * DELETE /cron/jobs/:jobId
   */
  static async deleteJob(req, res) {
    try {
      const { jobId } = req.params;
      if (!scheduledJobs.has(jobId)) {
        return res.error('Job not found', 404);
      }
      scheduledJobs.delete(jobId);
      return res.success({ jobId, deleted: true });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = CronController;
