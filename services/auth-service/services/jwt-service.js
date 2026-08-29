/**
 * NEXUSDIST Auth Service - JWT Token Service
 * Issues access tokens, refresh tokens, token validation, and revocation blacklist
 */

const CryptoUtils = require('../../../shared/utils/crypto');
const { ConfigDefaults } = require('../../../shared/config/defaults');
const { UnauthorizedError } = require('../../../shared/constants/errors');
const { database } = require('../../../database');

class JwtService {
  constructor() {
    this.secret = ConfigDefaults.JWT_SECRET;
    this.issuer = ConfigDefaults.JWT_ISSUER;
    this.revocationTable = database.getTable('sessions');
  }

  generateTokens(user) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const accessExp = issuedAt + 3600; // 1 hour
    const refreshExp = issuedAt + (7 * 86400); // 7 days

    const accessPayload = {
      userId: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      department: user.department,
      type: 'ACCESS',
      iat: issuedAt,
      exp: accessExp,
      iss: this.issuer
    };

    const refreshPayload = {
      userId: user.id,
      type: 'REFRESH',
      iat: issuedAt,
      exp: refreshExp,
      iss: this.issuer
    };

    const accessToken = this._sign(accessPayload);
    const refreshToken = this._sign(refreshPayload);

    // Save session in database
    this.revocationTable.insert({
      userId: user.id,
      refreshTokenHash: CryptoUtils.checksum(refreshToken),
      expiresAt: new Date(refreshExp * 1000).toISOString(),
      revoked: false
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        department: user.department,
        avatar: user.avatar
      }
    };
  }

  verifyAccessToken(token) {
    const payload = this._verify(token);
    if (payload.type !== 'ACCESS') {
      throw new UnauthorizedError('Invalid token type');
    }
    return payload;
  }

  refreshTokens(refreshToken) {
    const payload = this._verify(refreshToken);
    if (payload.type !== 'REFRESH') {
      throw new UnauthorizedError('Invalid refresh token');
    }

    const tokenHash = CryptoUtils.checksum(refreshToken);
    const session = this.revocationTable.findOne({ refreshTokenHash: tokenHash, revoked: false });

    if (!session) {
      throw new UnauthorizedError('Session revoked or invalid');
    }

    const userTable = database.getTable('users');
    const user = userTable.findById(payload.userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedError('User account inactive or deleted');
    }

    // Revoke old session
    this.revocationTable.update(session.id, { revoked: true });

    // Generate new pair
    return this.generateTokens(user);
  }

  revokeUserSessions(userId) {
    const sessions = this.revocationTable.find({ userId, revoked: false }).data;
    for (const s of sessions) {
      this.revocationTable.update(s.id, { revoked: true });
    }
    return sessions.length;
  }

  _sign(payload) {
    const header = { alg: 'HS256', typ: 'JWT' };
    const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = CryptoUtils.signHmac(`${headerB64}.${payloadB64}`, this.secret);
    return `${headerB64}.${payloadB64}.${signature}`;
  }

  _verify(token) {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedError('Missing token');
    }

    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedError('Malformed token');
    }

    const [headerB64, payloadB64, signature] = parts;
    const isValid = CryptoUtils.verifyHmac(`${headerB64}.${payloadB64}`, signature, this.secret);
    if (!isValid) {
      throw new UnauthorizedError('Token signature verification failed');
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);

    if (payload.exp && payload.exp < now) {
      throw new UnauthorizedError('Token expired');
    }

    return payload;
  }
}

module.exports = new JwtService();
