/**
 * NEXUSDIST - Enterprise Security and RBAC Authorization Engine
 * Implements PBKDF2 password hashing, Monotonic HMAC signatures,
 * Fine-grained Role-Based Access Control (RBAC), XSS/Injection sanitizers,
 * and Security Audit Trail Dispatcher.
 */

'use strict';

const crypto = require('crypto');
const EventEmitter = require('events');

const RolePermissions = {
  admin: [
    'cluster:read', 'cluster:write', 'cluster:admin',
    'services:read', 'services:write', 'services:restart', 'services:scale',
    'users:read', 'users:write', 'users:delete', 'users:roles',
    'tasks:read', 'tasks:write', 'tasks:cancel', 'tasks:retry',
    'queues:read', 'queues:write', 'queues:purge',
    'metrics:read', 'logs:read', 'traces:read',
    'alerts:read', 'alerts:write', 'alerts:acknowledge',
    'chaos:inject', 'chaos:recover',
    'database:read', 'database:write', 'database:migrate',
    'settings:read', 'settings:write'
  ],
  manager: [
    'cluster:read',
    'services:read', 'services:restart',
    'users:read', 'users:write',
    'tasks:read', 'tasks:write', 'tasks:cancel', 'tasks:retry',
    'queues:read',
    'metrics:read', 'logs:read', 'traces:read',
    'alerts:read', 'alerts:write', 'alerts:acknowledge',
    'database:read',
    'settings:read'
  ],
  developer: [
    'cluster:read',
    'services:read',
    'tasks:read', 'tasks:write', 'tasks:retry',
    'queues:read', 'queues:write',
    'metrics:read', 'logs:read', 'traces:read',
    'alerts:read',
    'database:read'
  ],
  user: [
    'cluster:read',
    'tasks:read', 'tasks:write',
    'metrics:read',
    'alerts:read'
  ]
};

class SecurityEngine extends EventEmitter {
  constructor(options = {}) {
    super();
    this.saltRounds = options.saltRounds || 16;
    this.iterations = options.iterations || 10000;
    this.keyLen = options.keyLen || 64;
    this.digest = options.digest || 'sha512';
    this.secret = options.secret || 'nexusdist_enterprise_master_secret_2026';
    this.auditLogs = [];
    this.maxAuditLogs = 5000;
  }

  hashPassword(password) {
    if (!password || typeof password !== 'string') {
      throw new Error('Password must be a non-empty string');
    }
    const salt = crypto.randomBytes(this.saltRounds).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, this.iterations, this.keyLen, this.digest).toString('hex');
    return `${salt}:${this.iterations}:${hash}`;
  }

  verifyPassword(password, storedHash) {
    if (!password || !storedHash) return false;
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;

    const [salt, iterationsStr, originalHash] = parts;
    const iterations = parseInt(iterationsStr, 10);
    const calculated = crypto.pbkdf2Sync(password, salt, iterations, this.keyLen, this.digest).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(originalHash, 'utf8'), Buffer.from(calculated, 'utf8'));
  }

  hasPermission(role, requiredPermission) {
    if (!role) return false;
    const permissions = RolePermissions[role.toLowerCase()] || [];
    if (permissions.includes('*') || permissions.includes('cluster:admin')) {
      return true;
    }
    return permissions.includes(requiredPermission);
  }

  hasAllPermissions(role, permissionsList = []) {
    return permissionsList.every(perm => this.hasPermission(role, perm));
  }

  hasAnyPermission(role, permissionsList = []) {
    return permissionsList.some(perm => this.hasPermission(role, perm));
  }

  sanitizeInput(input) {
    if (typeof input === 'string') {
      return input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;');
    }
    if (typeof input === 'object' && input !== null) {
      if (Array.isArray(input)) {
        return input.map(item => this.sanitizeInput(item));
      }
      const sanitized = {};
      for (const [key, val] of Object.entries(input)) {
        sanitized[key] = this.sanitizeInput(val);
      }
      return sanitized;
    }
    return input;
  }

  signPayload(payload) {
    const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', this.secret).update(data).digest('hex');
    return signature;
  }

  verifySignature(payload, signature) {
    if (!signature) return false;
    const expected = this.signPayload(payload);
    return crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expected, 'utf8'));
  }

  logAuditEvent(actor, action, target, details = {}, status = 'SUCCESS') {
    const auditRecord = {
      id: `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: Date.now(),
      actor: {
        userId: actor.id || actor.userId || 'system',
        username: actor.username || 'system',
        role: actor.role || 'system',
        ipAddress: actor.ip || '127.0.0.1'
      },
      action,
      target,
      details,
      status
    };

    this.auditLogs.push(auditRecord);
    if (this.auditLogs.length > this.maxAuditLogs) {
      this.auditLogs.shift();
    }

    this.emit('audit_event', auditRecord);
    return auditRecord;
  }

  getAuditLogs(filters = {}) {
    let result = [...this.auditLogs];

    if (filters.userId) {
      result = result.filter(r => r.actor.userId === filters.userId);
    }
    if (filters.action) {
      result = result.filter(r => r.action.toLowerCase().includes(filters.action.toLowerCase()));
    }
    if (filters.status) {
      result = result.filter(r => r.status === filters.status);
    }
    if (filters.fromTimestamp) {
      result = result.filter(r => r.timestamp >= filters.fromTimestamp);
    }
    if (filters.toTimestamp) {
      result = result.filter(r => r.timestamp <= filters.toTimestamp);
    }

    return result.sort((a, b) => b.timestamp - a.timestamp).slice(0, filters.limit || 100);
  }
}

const defaultSecurity = new SecurityEngine();

module.exports = {
  RolePermissions,
  SecurityEngine,
  defaultSecurity
};
