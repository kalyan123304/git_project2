/**
 * NEXUSDIST User Roles and Permission Matrix
 */

const Roles = Object.freeze({
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  DEVELOPER: 'DEVELOPER',
  USER: 'USER'
});

const Permissions = Object.freeze({
  // Cluster & Services
  SERVICES_VIEW: 'services:view',
  SERVICES_MANAGE: 'services:manage',
  SERVICES_RESTART: 'services:restart',
  SERVICES_CHAOS: 'services:chaos',

  // Tasks & Workers
  TASKS_VIEW: 'tasks:view',
  TASKS_CREATE: 'tasks:create',
  TASKS_EXECUTE: 'tasks:execute',
  TASKS_CANCEL: 'tasks:cancel',
  TASKS_DELETE: 'tasks:delete',
  WORKERS_MANAGE: 'workers:manage',

  // Queues & Events
  QUEUES_VIEW: 'queues:view',
  QUEUES_PUBLISH: 'queues:publish',
  QUEUES_PURGE: 'queues:purge',
  QUEUES_RETRY: 'queues:retry',
  EVENTS_VIEW: 'events:view',
  EVENTS_REPLAY: 'events:replay',

  // Monitoring & Telemetry
  MONITORING_VIEW: 'monitoring:view',
  METRICS_VIEW: 'metrics:view',
  LOGS_VIEW: 'logs:view',
  LOGS_EXPORT: 'logs:export',
  TRACES_VIEW: 'traces:view',
  ANALYTICS_VIEW: 'analytics:view',

  // Alerts
  ALERTS_VIEW: 'alerts:view',
  ALERTS_ACK: 'alerts:ack',
  ALERTS_MANAGE: 'alerts:manage',

  // Database
  DATABASE_VIEW: 'database:view',
  DATABASE_QUERY: 'database:query',
  DATABASE_MIGRATE: 'database:migrate',

  // User & RBAC Management
  USERS_VIEW: 'users:view',
  USERS_CREATE: 'users:create',
  USERS_EDIT: 'users:edit',
  USERS_DELETE: 'users:delete',
  ROLES_MANAGE: 'roles:manage',

  // System Settings
  SETTINGS_VIEW: 'settings:view',
  SETTINGS_MANAGE: 'settings:manage'
});

const RolePermissions = Object.freeze({
  [Roles.ADMIN]: Object.values(Permissions),
  [Roles.MANAGER]: [
    Permissions.SERVICES_VIEW,
    Permissions.SERVICES_RESTART,
    Permissions.TASKS_VIEW,
    Permissions.TASKS_CREATE,
    Permissions.TASKS_EXECUTE,
    Permissions.TASKS_CANCEL,
    Permissions.QUEUES_VIEW,
    Permissions.QUEUES_PUBLISH,
    Permissions.QUEUES_RETRY,
    Permissions.EVENTS_VIEW,
    Permissions.MONITORING_VIEW,
    Permissions.METRICS_VIEW,
    Permissions.LOGS_VIEW,
    Permissions.TRACES_VIEW,
    Permissions.ANALYTICS_VIEW,
    Permissions.ALERTS_VIEW,
    Permissions.ALERTS_ACK,
    Permissions.DATABASE_VIEW,
    Permissions.USERS_VIEW,
    Permissions.SETTINGS_VIEW
  ],
  [Roles.DEVELOPER]: [
    Permissions.SERVICES_VIEW,
    Permissions.TASKS_VIEW,
    Permissions.TASKS_CREATE,
    Permissions.TASKS_EXECUTE,
    Permissions.QUEUES_VIEW,
    Permissions.QUEUES_PUBLISH,
    Permissions.EVENTS_VIEW,
    Permissions.MONITORING_VIEW,
    Permissions.METRICS_VIEW,
    Permissions.LOGS_VIEW,
    Permissions.TRACES_VIEW,
    Permissions.ANALYTICS_VIEW,
    Permissions.ALERTS_VIEW,
    Permissions.DATABASE_VIEW,
    Permissions.DATABASE_QUERY
  ],
  [Roles.USER]: [
    Permissions.SERVICES_VIEW,
    Permissions.TASKS_VIEW,
    Permissions.TASKS_CREATE,
    Permissions.MONITORING_VIEW,
    Permissions.METRICS_VIEW,
    Permissions.ANALYTICS_VIEW,
    Permissions.ALERTS_VIEW
  ]
});

function hasPermission(role, permission) {
  if (!role) return false;
  const perms = RolePermissions[role.toUpperCase()] || [];
  return perms.includes(permission);
}

function hasAllPermissions(role, requiredPermissions = []) {
  return requiredPermissions.every(p => hasPermission(role, p));
}

function hasAnyPermission(role, requiredPermissions = []) {
  return requiredPermissions.some(p => hasPermission(role, p));
}

module.exports = {
  Roles,
  Permissions,
  RolePermissions,
  hasPermission,
  hasAllPermissions,
  hasAnyPermission
};
