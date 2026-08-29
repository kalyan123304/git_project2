/**
 * NEXUSDIST - User Session & Device Management Controller
 * Tracks active browser sessions, IP geolocations, User-Agent device fingerprints,
 * idle timeouts, and remote session terminations.
 */

'use strict';

const { getDatabase } = require('../../../database');
const { getLogger } = require('../../../shared/utils/logger');
const { prefixedId } = require('../../../shared/utils/id-generator');
const logger = getLogger('auth:session-controller');

// In-Memory Session Store
const activeSessions = new Map(); // sessionId -> SessionObject

class SessionController {
  /**
   * Create or register new session upon login
   */
  static createSession(userId, req, metadata = {}) {
    const sessionId = prefixedId('sess');
    const userAgent = req.headers ? (req.headers['user-agent'] || 'Unknown Browser') : 'Unknown';
    const ip = req.headers ? (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1') : '127.0.0.1';

    const session = {
      sessionId,
      userId,
      ip,
      userAgent,
      device: this._parseUserAgent(userAgent),
      location: this._simulateGeoIP(ip),
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      isCurrent: true,
      metadata
    };

    activeSessions.set(sessionId, session);
    logger.info(`Registered session ${sessionId} for user ${userId} (${session.device.os}/${session.device.browser})`);
    return session;
  }

  static _parseUserAgent(ua) {
    let browser = 'Chrome';
    let os = 'Windows 11';
    let deviceType = 'Desktop';

    if (ua.includes('Firefox')) browser = 'Firefox';
    else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
    else if (ua.includes('Edge')) browser = 'Edge';

    if (ua.includes('Macintosh')) os = 'macOS';
    else if (ua.includes('Linux')) os = 'Linux';
    else if (ua.includes('iPhone') || ua.includes('Android')) {
      os = ua.includes('iPhone') ? 'iOS' : 'Android';
      deviceType = 'Mobile';
    }

    return { browser, os, deviceType };
  }

  static _simulateGeoIP(ip) {
    if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip === '127.0.0.1') {
      return { city: 'Local Cluster', region: 'Internal VPC', country: 'US', timezone: 'UTC' };
    }
    return { city: 'San Francisco', region: 'California', country: 'US', timezone: 'America/Los_Angeles' };
  }

  /**
   * GET /sessions
   * List all active sessions for current user
   */
  static async listSessions(req, res) {
    try {
      const userId = req.user ? req.user.userId : req.query.userId;
      if (!userId) {
        return res.error('Unauthorized or missing userId', 401);
      }

      const sessions = Array.from(activeSessions.values())
        .filter(s => s.userId === userId)
        .sort((a, b) => new Date(b.lastActiveAt) - new Date(a.lastActiveAt));

      return res.success({
        userId,
        totalActiveSessions: sessions.length,
        sessions
      });
    } catch (err) {
      logger.error(`List sessions error: ${err.message}`);
      return res.error(err.message, 500);
    }
  }

  /**
   * DELETE /sessions/:sessionId
   * Terminate specific session
   */
  static async revokeSession(req, res) {
    try {
      const { sessionId } = req.params;
      if (!activeSessions.has(sessionId)) {
        return res.error('Session not found', 404);
      }

      activeSessions.delete(sessionId);
      logger.info(`Revoked session ${sessionId}`);
      return res.success({ sessionId, revoked: true, message: 'Session successfully terminated' });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }

  /**
   * DELETE /sessions
   * Terminate all sessions except current
   */
  static async revokeAllOtherSessions(req, res) {
    try {
      const userId = req.user ? req.user.userId : req.body.userId;
      const currentSessionId = req.body.currentSessionId;

      let count = 0;
      for (const [id, sess] of activeSessions.entries()) {
        if (sess.userId === userId && id !== currentSessionId) {
          activeSessions.delete(id);
          count++;
        }
      }

      logger.info(`Revoked ${count} other sessions for user ${userId}`);
      return res.success({ userId, revokedCount: count, message: `Terminated ${count} sessions.` });
    } catch (err) {
      return res.error(err.message, 500);
    }
  }
}

module.exports = SessionController;
