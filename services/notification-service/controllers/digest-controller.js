/**
 * NEXUSDIST - Notification Digest & Batching Controller
 * Bundles high-frequency alerts, task completions, and cluster status updates
 * into consolidated periodic email/Slack digests to prevent notification fatigue.
 */

'use strict';

const TemplateController = require('./template-controller');
const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const logger = getLogger('notification:digest-controller');

// In-Memory Digest Queues: Map(userId -> Array<NotificationItem>)
const digestQueues = new Map();

class DigestController {
  /**
   * Queue item for user's next batch digest
   */
  static enqueueDigest(userId, notificationItem) {
    if (!digestQueues.has(userId)) {
      digestQueues.set(userId, []);
    }
    digestQueues.get(userId).push({
      ...notificationItem,
      queuedAt: new Date().toISOString()
    });
  }

  /**
   * GET /digests/pending
   */
  static async listPendingDigests(req, res) {
    const pending = {};
    for (const [user, items] of digestQueues.entries()) {
      pending[user] = {
        itemCount: items.length,
        items
      };
    }

    return res.success({
      usersWithPendingDigests: digestQueues.size,
      pending
    });
  }

  /**
   * POST /digests/flush/:userId
   * Generate and dispatch consolidated digest
   */
  static async flushUserDigest(req, res) {
    try {
      const { userId } = req.params;
      const items = digestQueues.get(userId) || [];

      if (items.length === 0) {
        return res.success({ message: 'No pending items in digest queue', itemCount: 0 });
      }

      digestQueues.set(userId, []); // Clear queue

      const digestSummary = {
        userId,
        generatedAt: new Date().toISOString(),
        totalAlerts: items.length,
        criticalAlerts: items.filter(i => i.severity === 'CRITICAL').length,
        warningAlerts: items.filter(i => i.severity === 'WARN').length,
        items
      };

      logger.info(`Flushed digest for user ${userId} with ${items.length} items`);
      return res.success(digestSummary);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = DigestController;
