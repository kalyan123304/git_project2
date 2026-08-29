/**
 * NEXUSDIST - User Preferences & Customization Controller
 * Manages per-user UI layouts, theme palettes (dark, cyberpunk, light, high-contrast),
 * dashboard polling refresh intervals, telemetry chart time windows, and notification channels.
 */

'use strict';

const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const logger = getLogger('user:preferences-controller');

const userPreferences = new Map([
  ['usr_admin', {
    userId: 'usr_admin',
    theme: 'dark',
    chartRefreshIntervalMs: 2000,
    defaultTimeRange: '15m',
    compactTables: false,
    enableSoundAlerts: true,
    timezone: 'UTC',
    language: 'en-US',
    emailNotifications: true,
    slackWebhook: 'https://hooks.slack.com/services/T00/B00/X00'
  }]
]);

class PreferencesController {
  /**
   * GET /preferences
   */
  static async getPreferences(req, res) {
    try {
      const userId = req.user ? req.user.userId : req.query.userId || 'usr_admin';
      const prefs = userPreferences.get(userId) || {
        userId,
        theme: 'dark',
        chartRefreshIntervalMs: 3000,
        defaultTimeRange: '30m',
        compactTables: false,
        enableSoundAlerts: false,
        timezone: 'UTC',
        language: 'en-US',
        emailNotifications: true
      };

      return res.success(prefs);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * PUT /preferences
   */
  static async updatePreferences(req, res) {
    try {
      const userId = req.user ? req.user.userId : req.body.userId || 'usr_admin';
      const current = userPreferences.get(userId) || { userId };
      const updated = Object.assign({}, current, req.body, { updatedAt: new Date().toISOString() });

      userPreferences.set(userId, updated);
      logger.info(`Updated UI preferences for user ${userId}`);

      return res.success(updated);
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = PreferencesController;
