/**
 * NEXUSDIST - Enterprise Toast Notification & Alert Drawer Client
 * Implements animated toast notifications, sound cues, alert dismissals,
 * and system alert subscriptions over WebSockets.
 */

'use strict';

class NotificationSystem {
  constructor() {
    this.container = null;
    this.audioEnabled = false;
    this.history = [];
    this.unreadCount = 0;
  }

  init() {
    this._ensureContainer();
    this.bindWebSocketAlerts();
  }

  _ensureContainer() {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    this.container = container;
  }

  toast(title, message, type = 'info', duration = 4000) {
    this._ensureContainer();

    const toastEl = document.createElement('div');
    toastEl.className = `toast-item toast-${type} animate-slide-in`;

    const iconMap = {
      success: '✓',
      info: 'ℹ',
      warning: '⚠',
      error: '✕',
      critical: '⚡'
    };

    toastEl.innerHTML = `
      <div class="toast-icon">${iconMap[type] || 'ℹ'}</div>
      <div class="toast-content">
        <div class="toast-title">${title}</div>
        <div class="toast-message">${message}</div>
      </div>
      <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;

    this.container.appendChild(toastEl);

    // Save in history
    this.history.unshift({
      id: Date.now(),
      title,
      message,
      type,
      time: new Date().toLocaleTimeString()
    });
    this.updateNotificationBadge();

    setTimeout(() => {
      if (toastEl.parentElement) {
        toastEl.classList.add('animate-fade-out');
        setTimeout(() => toastEl.remove(), 300);
      }
    }, duration);
  }

  success(message, title = 'Success') {
    this.toast(title, message, 'success', 3500);
  }

  info(message, title = 'Information') {
    this.toast(title, message, 'info', 3500);
  }

  warning(message, title = 'Warning') {
    this.toast(title, message, 'warning', 5000);
  }

  error(message, title = 'Error') {
    this.toast(title, message, 'error', 6000);
  }

  critical(message, title = 'Critical Incident') {
    this.toast(title, message, 'critical', 8000);
  }

  updateNotificationBadge() {
    const badge = document.getElementById('header-notif-badge');
    if (badge) {
      this.unreadCount++;
      badge.textContent = this.unreadCount > 99 ? '99+' : this.unreadCount;
      badge.style.display = this.unreadCount > 0 ? 'inline-block' : 'none';
    }
  }

  clearBadge() {
    this.unreadCount = 0;
    const badge = document.getElementById('header-notif-badge');
    if (badge) {
      badge.style.display = 'none';
    }
  }

  bindWebSocketAlerts() {
    if (typeof WSClient !== 'undefined') {
      WSClient.on('alert:created', (alert) => {
        const sev = (alert.severity || 'WARNING').toLowerCase();
        if (sev === 'critical') {
          this.critical(alert.description || alert.title, `CRITICAL: ${alert.title}`);
        } else if (sev === 'warning') {
          this.warning(alert.description || alert.title, `ALERT: ${alert.title}`);
        } else {
          this.info(alert.description || alert.title, alert.title);
        }
      });
    }
  }
}

const Notifications = new NotificationSystem();
document.addEventListener('DOMContentLoaded', () => Notifications.init());
