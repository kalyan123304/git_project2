/**
 * NEXUSDIST - User Schema Definition & Validation
 */

'use strict';

const UserSchema = {
  tableName: 'users',
  primaryKey: 'id',
  indexes: [
    { name: 'idx_users_email', field: 'email', unique: true },
    { name: 'idx_users_username', field: 'username', unique: true },
    { name: 'idx_users_role', field: 'role', unique: false },
    { name: 'idx_users_status', field: 'status', unique: false },
    { name: 'idx_users_created_at', field: 'createdAt', unique: false }
  ],
  fields: {
    id: { type: 'string', required: true },
    username: { type: 'string', required: true, minLength: 3, maxLength: 50 },
    email: { type: 'string', required: true, format: 'email' },
    passwordHash: { type: 'string', required: true },
    role: { type: 'string', required: true, enum: ['admin', 'manager', 'developer', 'user'], default: 'user' },
    status: { type: 'string', required: true, enum: ['active', 'suspended', 'pending', 'deleted'], default: 'active' },
    firstName: { type: 'string', default: '' },
    lastName: { type: 'string', default: '' },
    avatarUrl: { type: 'string', default: '' },
    organizationId: { type: 'string', default: 'org-default' },
    department: { type: 'string', default: 'Engineering' },
    lastLoginAt: { type: 'number', default: null },
    loginCount: { type: 'number', default: 0 },
    mfaEnabled: { type: 'boolean', default: false },
    mfaSecret: { type: 'string', default: null },
    permissions: { type: 'array', default: [] },
    metadata: { type: 'object', default: {} },
    createdAt: { type: 'number', default: () => Date.now() },
    updatedAt: { type: 'number', default: () => Date.now() }
  },

  validate(data) {
    const errors = [];
    if (!data.username || typeof data.username !== 'string' || data.username.length < 3) {
      errors.push('Username must be a string with at least 3 characters');
    }
    if (!data.email || typeof data.email !== 'string' || !data.email.includes('@')) {
      errors.push('Valid email address is required');
    }
    if (!data.passwordHash) {
      errors.push('Password hash is required');
    }
    if (data.role && !['admin', 'manager', 'developer', 'user'].includes(data.role.toLowerCase())) {
      errors.push('Invalid role assigned');
    }
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};

module.exports = UserSchema;
