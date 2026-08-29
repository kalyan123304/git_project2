/**
 * NEXUSDIST - RFC 6238 TOTP (Time-Based One-Time Password) Engine
 * Generates and validates 6-digit TOTP tokens using HMAC-SHA1/SHA256 with drift windows,
 * base32 secret generation, and cryptographic recovery codes.
 */

'use strict';

const crypto = require('crypto');

const BASE32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

class TOTPService {
  /**
   * Generate random base32 encoded secret key
   */
  static generateSecret(byteLength = 20) {
    const bytes = crypto.randomBytes(byteLength);
    let secret = '';
    for (let i = 0; i < bytes.length; i++) {
      secret += BASE32_CHARS[bytes[i] % 32];
    }
    return secret;
  }

  /**
   * Base32 decode helper
   */
  static _base32Decode(secret) {
    const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = '';
    for (let i = 0; i < clean.length; i++) {
      const val = BASE32_CHARS.indexOf(clean[i]);
      bits += val.toString(2).padStart(5, '0');
    }

    const bytes = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) {
      bytes.push(parseInt(bits.slice(i, i + 8), 2));
    }
    return Buffer.from(bytes);
  }

  /**
   * Generate 6-digit TOTP code for a given timestamp
   */
  static generateToken(secret, timestamp = Date.now(), timeStepSec = 30) {
    const counter = Math.floor(timestamp / 1000 / timeStepSec);
    const counterBuf = Buffer.alloc(8);
    counterBuf.writeBigUInt64BE(BigInt(counter), 0);

    const keyBuf = this._base32Decode(secret);
    const hmac = crypto.createHmac('sha1', keyBuf).update(counterBuf).digest();

    // Dynamic truncation
    const offset = hmac[hmac.length - 1] & 0x0f;
    const codeInt = ((hmac[offset] & 0x7f) << 24) |
                    ((hmac[offset + 1] & 0xff) << 16) |
                    ((hmac[offset + 2] & 0xff) << 8) |
                    (hmac[offset + 3] & 0xff);

    const token = (codeInt % 1000000).toString().padStart(6, '0');
    return token;
  }

  /**
   * Verify TOTP token with time drift tolerance window (+-1 time step = +-30s)
   */
  static verifyToken(secret, token, window = 1, timestamp = Date.now()) {
    if (!token || typeof token !== 'string') return false;
    const cleanToken = token.trim();

    for (let w = -window; w <= window; w++) {
      const checkTime = timestamp + (w * 30 * 1000);
      const expected = this.generateToken(secret, checkTime);
      if (crypto.timingSafeEqual(Buffer.from(cleanToken), Buffer.from(expected))) {
        return true;
      }
    }
    return false;
  }

  /**
   * Generate 8 single-use cryptographic recovery backup codes
   */
  static generateRecoveryCodes(count = 8) {
    const codes = [];
    for (let i = 0; i < count; i++) {
      const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
      const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
      codes.push(`${part1}-${part2}`);
    }
    return codes;
  }

  /**
   * Generate OTPAuth URI for authenticator app enrollment
   */
  static getOtpAuthURI(accountName, secret, issuer = 'NEXUSDIST') {
    return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  }
}

module.exports = TOTPService;
