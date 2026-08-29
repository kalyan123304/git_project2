/**
 * Unit Tests - Security, PBKDF2 Password Hashing & RBAC Authorization
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { SecurityEngine, RolePermissions } = require('../../shared/security');

describe('Security, PBKDF2 & RBAC Engine Tests', () => {
  it('should hash and verify passwords using salted PBKDF2', () => {
    const security = new SecurityEngine({ iterations: 1000 });
    const password = 'SuperSecretEnterprisePassword2026!';
    const hash = security.hashPassword(password);

    expect(hash).toContain(':');
    expect(security.verifyPassword(password, hash)).toBe(true);
    expect(security.verifyPassword('WrongPassword', hash)).toBe(false);
  });

  it('should evaluate role-based access control (RBAC) permissions', () => {
    const security = new SecurityEngine();

    expect(security.hasPermission('admin', 'cluster:admin')).toBe(true);
    expect(security.hasPermission('admin', 'chaos:inject')).toBe(true);
    expect(security.hasPermission('developer', 'tasks:write')).toBe(true);
    expect(security.hasPermission('user', 'tasks:read')).toBe(true);
    expect(security.hasPermission('user', 'chaos:inject')).toBe(false);
    expect(security.hasPermission('user', 'users:delete')).toBe(false);
  });

  it('should sanitize strings and nested payloads against XSS attacks', () => {
    const security = new SecurityEngine();
    const maliciousPayload = {
      title: '<script>alert("hack")</script>',
      nested: {
        bio: 'Hello <img src=x onerror=alert(1)>'
      }
    };

    const clean = security.sanitizeInput(maliciousPayload);
    expect(clean.title).toBe('&lt;script&gt;alert(&quot;hack&quot;)&lt;&#x2F;script&gt;');
    expect(clean.nested.bio).toContain('&lt;img');
  });

  it('should create and verify HMAC signatures for tamper prevention', () => {
    const security = new SecurityEngine({ secret: 'test-secret-key-123' });
    const payload = { userId: 'usr_100', role: 'admin' };

    const signature = security.signPayload(payload);
    expect(typeof signature).toBe('string');
    expect(security.verifySignature(payload, signature)).toBe(true);

    const tampered = { userId: 'usr_100', role: 'root' };
    expect(security.verifySignature(tampered, signature)).toBe(false);
  });
});
