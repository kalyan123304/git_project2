/**
 * NEXUSDIST Notification Service - Controller
 * Manages notification dispatching, webhook simulations, and templates
 */

const { database } = require('../../../database');
const { prefixedId } = require('../../../shared/utils/id-generator');
const Validator = require('../../../shared/utils/validator');
const { eventBus } = require('../../../shared/events/event-bus');
const { SystemEvents } = require('../../../shared/constants/events');

class NotificationController {
  constructor() {
    this.templates = [
      { id: 'tpl_task_complete', name: 'Task Complete Digest', channel: 'EMAIL', body: 'Task {{taskId}} has completed successfully with code {{status}}.' },
      { id: 'tpl_alert_critical', name: 'Critical Incident Alert', channel: 'SLACK', body: 'ALERT: {{service}} reported {{metric}} violation: {{value}}.' },
      { id: 'tpl_user_welcome', name: 'Tenant Welcome Email', channel: 'EMAIL', body: 'Welcome to NEXUSDIST, {{username}}!' }
    ];
  }

  async listNotifications(req, res) {
    const logTable = database.getTable('logs');
    const logs = logTable.find({ service: 'notification-service' }, { limit: 50, sort: { _createdAt: -1 } });

    res.success({
      notifications: logs.data,
      total: logs.total
    });
  }

  async sendNotification(req, res) {
    const { title, message, channel = 'IN_APP', recipient = 'admin@nexusdist.io' } = req.body;

    Validator.validate(req.body, {
      title: { type: 'string', required: true },
      message: { type: 'string', required: true }
    });

    const notifRecord = {
      id: prefixedId('notif'),
      title,
      message,
      channel,
      recipient,
      status: 'DELIVERED',
      sentAt: new Date().toISOString()
    };

    database.getTable('logs').insert({
      id: notifRecord.id,
      service: 'notification-service',
      level: 'INFO',
      message: `[${channel} -> ${recipient}] ${title}: ${message}`,
      timestamp: notifRecord.sentAt
    });

    eventBus.emit(SystemEvents.NOTIFICATION_DELIVERED, notifRecord, { sourceService: 'notification-service' });

    res.success(notifRecord, 201, { message: 'Notification dispatched' });
  }

  getTemplates(req, res) {
    res.success({ templates: this.templates });
  }
}

module.exports = new NotificationController();
