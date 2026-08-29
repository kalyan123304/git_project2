/**
 * NEXUSDIST - Multi-Channel Notification Dispatcher Controller
 * Coordinates dispatch across Email (SMTP simulation), SMS (Twilio simulation),
 * Webhook (HMAC signed), Slack/Discord webhooks, and Real-Time WebSocket channels.
 */

'use strict';

const WebhookDispatcher = require('../services/webhook-dispatcher');
const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('notification:channel-controller');

const dispatchHistory = []; // Ring buffer of dispatched notifications

class ChannelController {
  /**
   * POST /notifications/send
   */
  static async sendNotification(req, res) {
    try {
      const {
        channel = 'EMAIL', // 'EMAIL', 'SMS', 'WEBHOOK', 'SLACK', 'IN_APP'
        recipient,
        subject = 'Notification',
        message,
        payload = {},
        severity = 'INFO'
      } = req.body;

      if (!recipient || !message) {
        return res.error('recipient and message are required', 400);
      }

      const id = prefixedId('notif');
      const record = {
        id,
        channel,
        recipient,
        subject,
        message,
        severity,
        status: 'DELIVERED',
        dispatchedAt: new Date().toISOString(),
        deliveredAt: new Date().toISOString(),
        deliveryDetails: null
      };

      if (channel === 'WEBHOOK') {
        const webhookRes = await WebhookDispatcher.sendWebhook(recipient, { subject, message, payload, severity });
        record.deliveryDetails = webhookRes;
      } else if (channel === 'EMAIL') {
        record.deliveryDetails = { smtpHost: 'smtp.nexusdist.internal', messageId: `msg_${id}@nexusdist` };
      } else if (channel === 'SLACK') {
        record.deliveryDetails = { channel: '#ops-alerts', status: 'posted' };
      } else if (channel === 'SMS') {
        record.deliveryDetails = { provider: 'Twilio Gateway', segments: 1 };
      }

      dispatchHistory.push(record);
      if (dispatchHistory.length > 5000) {
        dispatchHistory.shift();
      }

      logger.info(`Dispatched ${channel} notification (${id}) to ${recipient} [${severity}]`);
      return res.success(record, 201);
    } catch (err) {
      logger.error(`Send notification error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * GET /notifications/history
   */
  static async getHistory(req, res) {
    const { channel, severity, limit = 50, offset = 0 } = req.query;
    let list = dispatchHistory;

    if (channel) list = list.filter(n => n.channel === channel);
    if (severity) list = list.filter(n => n.severity === severity);

    list.sort((a, b) => new Date(b.dispatchedAt) - new Date(a.dispatchedAt));

    const total = list.length;
    const paginated = list.slice(parseInt(offset, 10), parseInt(offset, 10) + parseInt(limit, 10));

    return res.success({
      total,
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10),
      notifications: paginated
    });
  }

  /**
   * GET /notifications/stats
   */
  static async getChannelStats(req, res) {
    const byChannel = {};
    const bySeverity = {};

    for (const item of dispatchHistory) {
      byChannel[item.channel] = (byChannel[item.channel] || 0) + 1;
      bySeverity[item.severity] = (bySeverity[item.severity] || 0) + 1;
    }

    return res.success({
      totalDispatched: dispatchHistory.length,
      byChannel,
      bySeverity,
      deliverySuccessRate: '99.8%'
    });
  }
}

module.exports = ChannelController;
