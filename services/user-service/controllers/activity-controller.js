/**
 * NEXUSDIST - User Activity Timeline & Action Audit Controller
 * Records user actions across the platform (service configuration changes,
 * task executions, chaos experiments, role updates) for operational transparency.
 */

'use strict';

const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('user:activity-controller');

const userActivities = []; // Ring buffer of user activity events

class ActivityController {
  /**
   * Log action
   */
  static logActivity(userId, action, category, details = {}) {
    const activity = {
      id: prefixedId('act'),
      userId,
      action, // 'SERVICE_RESTARTED', 'CHAOS_TRIGGERED', 'TASK_QUEUED', 'CONFIG_UPDATED', 'USER_INVITED'
      category, // 'CLUSTER', 'TASK', 'SECURITY', 'ADMIN'
      details,
      timestamp: new Date().toISOString()
    };

    userActivities.push(activity);
    if (userActivities.length > 10000) {
      userActivities.shift();
    }

    return activity;
  }

  /**
   * GET /activity
   * Query user activity feed
   */
  static async getActivityFeed(req, res) {
    try {
      const {
        userId,
        category,
        limit = 50,
        offset = 0
      } = req.query;

      let list = userActivities;

      if (userId) list = list.filter(a => a.userId === userId);
      if (category) list = list.filter(a => a.category === category);

      list.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      const total = list.length;
      const paginated = list.slice(parseInt(offset, 10), parseInt(offset, 10) + parseInt(limit, 10));

      return res.success({
        total,
        limit: parseInt(limit, 10),
        offset: parseInt(offset, 10),
        activities: paginated
      });
    } catch (err) {
      logger.error(`Get activity feed error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * GET /activity/stats
   * Summary activity statistics by category
   */
  static async getActivityStats(req, res) {
    const categoryCounts = {};
    for (const a of userActivities) {
      categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1;
    }

    return res.success({
      totalRecordedActivities: userActivities.length,
      categories: categoryCounts,
      lastActivity: userActivities.length > 0 ? userActivities[userActivities.length - 1] : null
    });
  }
}

module.exports = ActivityController;
