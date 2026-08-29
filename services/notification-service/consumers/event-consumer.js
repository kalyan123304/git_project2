/**
 * NEXUSDIST Notification Service - Event Consumer
 * Consumes cluster events and triggers notifications across channels (In-App, Email, Webhook)
 */

const { EventSubscriber } = require('../../../shared/events/event-publisher');
const { getLogger } = require('../../../shared/utils/logger');
const { database } = require('../../../database');
const { prefixedId } = require('../../../shared/utils/id-generator');

class NotificationEventConsumer {
  constructor() {
    this.logger = getLogger('notification:consumer');
    this.subscriber = new EventSubscriber('notification-service');
  }

  start() {
    // 1. Task Completed / Failed Notifications
    this.subscriber.subscribe('task.*', async (event) => {
      if (event.name === 'task.completed') {
        this._recordNotification({
          title: 'Distributed Task Completed',
          message: `Task ${event.data.taskId} finished successfully in ${event.data.durationMs}ms`,
          type: 'SUCCESS',
          channel: 'IN_APP',
          metadata: event.data
        });
      } else if (event.name === 'task.failed') {
        this._recordNotification({
          title: 'Distributed Task Failed',
          message: `Task ${event.data.taskId} failed after ${event.data.attempts} attempts: ${event.data.error}`,
          type: 'ERROR',
          channel: 'IN_APP',
          metadata: event.data
        });
      }
    });

    // 2. Alert Triggered Notifications
    this.subscriber.subscribe('alert.*', async (event) => {
      if (event.name === 'alert.triggered') {
        this._recordNotification({
          title: `Alert Triggered: ${event.data.ruleName}`,
          message: event.data.message,
          type: 'WARNING',
          channel: 'WEBHOOK',
          metadata: event.data
        });
      }
    });

    // 3. User Lifecycle Notifications
    this.subscriber.subscribe('user.*', async (event) => {
      if (event.name === 'user.created') {
        this._recordNotification({
          title: 'New User Registered',
          message: `User ${event.data.username} (${event.data.email}) onboarded into cluster`,
          type: 'INFO',
          channel: 'EMAIL',
          metadata: event.data
        });
      }
    });

    this.logger.info('Notification Event Consumers active');
  }

  _recordNotification(data) {
    const table = database.getTable('logs');
    table.insert({
      id: prefixedId('notif'),
      service: 'notification-service',
      level: data.type === 'ERROR' ? 'ERROR' : data.type === 'WARNING' ? 'WARN' : 'INFO',
      message: `[${data.channel}] ${data.title}: ${data.message}`,
      timestamp: new Date().toISOString()
    });
  }
}

module.exports = new NotificationEventConsumer();
