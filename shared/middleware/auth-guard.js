/**
 * NEXUSDIST Authentication & RBAC Authorization Middleware
 */

const { UnauthorizedError, ForbiddenError } = require('../constants/errors');
const { hasPermission } = require('../constants/roles');
const CryptoUtils = require('../utils/crypto');
const { ConfigDefaults } = require('../config/defaults');

class AuthGuard {
  /**
   * Generates a signed JWT payload simulation
   */
  static signToken(payload, secret = ConfigDefaults.JWT_SECRET, expiresIn = '1h') {
    const header = { alg: 'HS256', typ: 'JWT' };
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + 3600; // 1h in seconds

    const fullPayload = {
      ...payload,
      iat: issuedAt,
      exp: expiresAt,
      iss: ConfigDefaults.JWT_ISSUER
    };

    const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
    const signature = CryptoUtils.signHmac(`${headerB64}.${payloadB64}`, secret);

    return `${headerB64}.${payloadB64}.${signature}`;
  }

  /**
   * Verifies signed JWT token
   */
  static verifyToken(token, secret = ConfigDefaults.JWT_SECRET) {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedError('Token missing');
    }

    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedError('Invalid token format');
    }

    const [headerB64, payloadB64, signature] = parts;
    const isValidSig = CryptoUtils.verifyHmac(`${headerB64}.${payloadB64}`, signature, secret);
    if (!isValidSig) {
      throw new UnauthorizedError('Invalid token signature');
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);

    if (payload.exp && payload.exp < nowSec) {
      throw new UnauthorizedError('Token has expired');
    }

    return payload;
  }

  /**
   * Express/Microservice middleware requiring valid authentication
   */
  static authenticate(secret = ConfigDefaults.JWT_SECRET) {
    return (req, res, next) => {
      const authHeader = req.headers['authorization'];
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing or invalid Authorization header');
      }

      const token = authHeader.substring(7).trim();
      try {
        const user = AuthGuard.verifyToken(token, secret);
        req.user = user;
        next();
      } catch (err) {
        throw new UnauthorizedError(err.message);
      }
    };
  }

  /**
   * Middleware requiring a specific RBAC permission
   */
  static requirePermission(permission) {
    return (req, res, next) => {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const role = req.user.role || 'USER';
      if (!hasPermission(role, permission)) {
        throw new ForbiddenError(`User with role '${role}' lacks permission '${permission}'`);
      }

      next();
    };
  }
}

module.exports = AuthGuard;
