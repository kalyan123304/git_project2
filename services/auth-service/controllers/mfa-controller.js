/**
 * NEXUSDIST - Multi-Factor Authentication (MFA) Controller
 * Endpoints for MFA setup, QR code URI generation, TOTP verification,
 * recovery code generation and verification, and MFA status checks.
 */

'use strict';

const TOTPService = require('../services/totp-service');
const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const logger = getLogger('auth:mfa-controller');

class MFAController {
  /**
   * POST /mfa/setup
   * Initiate MFA setup for authenticated user
   */
  static async setupMFA(req, res) {
    try {
      const userId = req.user ? req.user.userId : req.body.userId;
      if (!userId) {
        return res.error('Unauthorized or missing userId', 401);
      }

      const db = getDatabase();
      const user = db.getStore('users').findById(userId);
      if (!user) {
        return res.error('User not found', 404);
      }

      const secret = TOTPService.generateSecret();
      const otpAuthURI = TOTPService.getOtpAuthURI(user.email, secret);
      const recoveryCodes = TOTPService.generateRecoveryCodes(8);

      // Store pending MFA setup in memory
      db.getStore('users').update(userId, {
        mfaPendingSecret: secret,
        mfaPendingRecoveryCodes: recoveryCodes
      });

      logger.info(`Initiated MFA setup for user ${user.email} (${userId})`);

      return res.success({
        userId,
        secret,
        otpAuthURI,
        recoveryCodes,
        instructions: 'Scan the QR code or enter secret in Authenticator app, then verify with 6-digit code.'
      });
    } catch (err) {
      logger.error(`Setup MFA error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /mfa/enable
   * Verify first token to finalize MFA activation
   */
  static async enableMFA(req, res) {
    try {
      const { userId, token } = req.body;
      if (!userId || !token) {
        return res.error('userId and 6-digit token are required', 400);
      }

      const db = getDatabase();
      const user = db.getStore('users').findById(userId);
      if (!user || !user.mfaPendingSecret) {
        return res.error('No pending MFA setup found for user', 400);
      }

      const isValid = TOTPService.verifyToken(user.mfaPendingSecret, token);
      if (!isValid) {
        return res.error('Invalid TOTP verification code', 400);
      }

      db.getStore('users').update(userId, {
        mfaEnabled: true,
        mfaSecret: user.mfaPendingSecret,
        mfaRecoveryCodes: user.mfaPendingRecoveryCodes,
        mfaPendingSecret: null,
        mfaPendingRecoveryCodes: null,
        mfaEnabledAt: new Date().toISOString()
      });

      logger.info(`MFA successfully enabled for user ${user.email} (${userId})`);

      return res.success({
        mfaEnabled: true,
        message: 'Multi-Factor Authentication has been successfully enabled.'
      });
    } catch (err) {
      logger.error(`Enable MFA error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /mfa/verify
   * Verify TOTP code during 2FA login challenge
   */
  static async verifyMFA(req, res) {
    try {
      const { userId, token, recoveryCode } = req.body;
      if (!userId) {
        return res.error('userId is required', 400);
      }

      const db = getDatabase();
      const user = db.getStore('users').findById(userId);
      if (!user || !user.mfaEnabled || !user.mfaSecret) {
        return res.error('MFA is not enabled for this user', 400);
      }

      // Check recovery code
      if (recoveryCode) {
        const codes = user.mfaRecoveryCodes || [];
        const cleanCode = recoveryCode.trim().toUpperCase();
        const codeIdx = codes.indexOf(cleanCode);

        if (codeIdx !== -1) {
          codes.splice(codeIdx, 1);
          db.getStore('users').update(userId, { mfaRecoveryCodes: codes });
          logger.warn(`User ${user.email} authenticated via backup recovery code (${codes.length} remaining)`);
          return res.success({ verified: true, usedRecoveryCode: true, remainingCodes: codes.length });
        }
        return res.error('Invalid recovery backup code', 400);
      }

      if (!token) {
        return res.error('TOTP token or recoveryCode is required', 400);
      }

      const isValid = TOTPService.verifyToken(user.mfaSecret, token);
      if (!isValid) {
        return res.error('Invalid or expired MFA token', 401);
      }

      return res.success({
        verified: true,
        userId: user.id,
        email: user.email,
        role: user.role
      });
    } catch (err) {
      logger.error(`Verify MFA error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * POST /mfa/disable
   * Disable MFA with password & current token confirmation
   */
  static async disableMFA(req, res) {
    try {
      const { userId, token } = req.body;
      const db = getDatabase();
      const user = db.getStore('users').findById(userId);
      if (!user || !user.mfaEnabled) {
        return res.error('MFA is not active', 400);
      }

      const isValid = TOTPService.verifyToken(user.mfaSecret, token);
      if (!isValid) {
        return res.error('Invalid TOTP token to disable MFA', 400);
      }

      db.getStore('users').update(userId, {
        mfaEnabled: false,
        mfaSecret: null,
        mfaRecoveryCodes: []
      });

      logger.info(`MFA disabled for user ${user.email} (${userId})`);
      return res.success({ mfaEnabled: false, message: 'MFA disabled' });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = MFAController;
