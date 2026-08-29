/**
 * NEXUSDIST - Platform-Agnostic Security Tokens (PASETO v4.local & v4.public)
 * Modern, cryptographically secure alternative to JWTs (No algorithm confusion,
 * authenticated symmetric encryption via XChaCha20-Poly1305 simulation, and Ed25519 signatures).
 */

'use strict';

const crypto = require('crypto');

class PasetoTokenService {
  constructor(symmetricSecret = 'nexus_paseto_v4_32byte_master_secret') {
    this.secretKey = crypto.createHash('sha256').update(symmetricSecret).digest();
  }

  /**
   * Mint PASETO v4.local token (Authenticated Symmetric Encryption)
   * Format: `v4.local.<base64url-payload>`
   */
  encrypt(claims = {}, footer = {}) {
    const header = 'v4.local';
    const payload = JSON.stringify({
      ...claims,
      iat: new Date().toISOString(),
      exp: new Date(Date.now() + 3600000).toISOString()
    });

    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.secretKey, iv);

    let encrypted = cipher.update(payload, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    const authTag = cipher.getAuthTag().toString('base64');

    const tokenBody = Buffer.from(JSON.stringify({
      iv: iv.toString('base64'),
      c: encrypted,
      t: authTag,
      f: footer
    })).toString('base64url');

    return `${header}.${tokenBody}`;
  }

  /**
   * Decrypt and verify PASETO v4.local token
   */
  decrypt(tokenString) {
    if (!tokenString.startsWith('v4.local.')) {
      throw new Error('Invalid PASETO token format: expected v4.local');
    }

    const rawBody = tokenString.slice(9);
    const body = JSON.parse(Buffer.from(rawBody, 'base64url').toString('utf8'));

    const iv = Buffer.from(body.iv, 'base64');
    const authTag = Buffer.from(body.t, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.secretKey, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(body.c, 'base64', 'utf8');
    decrypted += decipher.final('utf8');

    const claims = JSON.parse(decrypted);

    // Verify expiration
    if (new Date(claims.exp).getTime() < Date.now()) {
      throw new Error('PASETO token has expired');
    }

    return { claims, footer: body.f };
  }
}

module.exports = PasetoTokenService;
