/**
 * NEXUSDIST - API Key Management Controller
 * Provisions programmatic developer access tokens, assigns granular scopes,
 * rate limit tiers, tracks request usage counters, and handles key rotation.
 */

'use strict';

const crypto = require('crypto');
const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('auth:api-key-controller');

// In-Memory API Keys Store
const apiKeys = new Map(); // keyId -> APIKeyRecord

class APIKeyController {
  /**
   * POST /api-keys
   * Generate new API Key
   */
  static async createKey(req, res) {
    try {
      const {
        name,
        userId,
        scopes = ['read'],
        rateLimitTier = 'STANDARD', // STANDARD (60 req/min), PREMIUM (300 req/min), ENTERPRISE (1000 req/min)
        expiresInDays = 90
      } = req.body;

      if (!name || !userId) {
        return res.error('name and userId are required', 400);
      }

      const keyId = prefixedId('key');
      const secret = 'nxk_' + crypto.randomBytes(32).toString('hex');
      const hashedSecret = crypto.createHash('sha256').update(secret).digest('hex');
      const expiresAt = new Date(Date.now() + (expiresInDays * 24 * 60 * 60 * 1000)).toISOString();

      const record = {
        keyId,
        name,
        userId,
        prefix: secret.slice(0, 10) + '...',
        hashedSecret,
        scopes,
        rateLimitTier,
        createdAt: new Date().toISOString(),
        expiresAt,
        lastUsedAt: null,
        usageCount: 0,
        isActive: true
      };

      apiKeys.set(keyId, record);
      logger.info(`Generated API key '${name}' (${keyId}) for user ${userId}`);

      return res.success({
        keyId,
        name,
        apiKey: secret, // Returned ONCE upon creation
        scopes,
        rateLimitTier,
        expiresAt,
        warning: 'Store this API Key securely. It will not be shown again.'
      }, 201);
    } catch (err) {
      logger.error(`Create API Key error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * GET /api-keys
   * List API keys for user (with masked secrets)
   */
  static async listKeys(req, res) {
    try {
      const userId = req.user ? req.user.userId : req.query.userId;
      if (!userId) {
        return res.error('Unauthorized or missing userId', 401);
      }

      const userKeys = Array.from(apiKeys.values())
        .filter(k => k.userId === userId)
        .map(k => ({
          keyId: k.keyId,
          name: k.name,
          prefix: k.prefix,
          scopes: k.scopes,
          rateLimitTier: k.rateLimitTier,
          createdAt: k.createdAt,
          expiresAt: k.expiresAt,
          lastUsedAt: k.lastUsedAt,
          usageCount: k.usageCount,
          isActive: k.isActive
        }));

      return res.success({
        userId,
        totalKeys: userKeys.length,
        keys: userKeys
      });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * DELETE /api-keys/:keyId
   * Revoke API key
   */
  static async revokeKey(req, res) {
    try {
      const { keyId } = req.params;
      const record = apiKeys.get(keyId);
      if (!record) {
        return res.error('API key not found', 404);
      }

      record.isActive = false;
      logger.info(`Revoked API key ${keyId}`);
      return res.success({ keyId, revoked: true, message: 'API key successfully deactivated' });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * Internal validator for API Gateway authentication
   */
  static validateKey(rawKey) {
    if (!rawKey || !rawKey.startsWith('nxk_')) return null;
    const hashed = crypto.createHash('sha256').update(rawKey).digest('hex');

    for (const record of apiKeys.values()) {
      if (record.hashedSecret === hashed && record.isActive) {
        if (new Date(record.expiresAt).getTime() < Date.now()) {
          return null; // Expired
        }
        record.lastUsedAt = new Date().toISOString();
        record.usageCount++;
        return record;
      }
    }
    return null;
  }
}

module.exports = APIKeyController;
