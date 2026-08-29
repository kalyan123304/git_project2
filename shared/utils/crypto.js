/**
 * NEXUSDIST Cryptography and Password Utilities
 * Handles PBKDF2 hashing, HMAC signing, token encryption, and timing-safe comparison
 */

const crypto = require('crypto');

const HASH_CONFIG = {
  iterations: 100000,
  keyLength: 64,
  digest: 'sha512',
  saltBytes: 16
};

class CryptoUtils {
  /**
   * Hashes a password using PBKDF2 with a secure salt
   */
  static hashPassword(password) {
    return new Promise((resolve, reject) => {
      const salt = crypto.randomBytes(HASH_CONFIG.saltBytes).toString('hex');
      crypto.pbkdf2(
        password,
        salt,
        HASH_CONFIG.iterations,
        HASH_CONFIG.keyLength,
        HASH_CONFIG.digest,
        (err, derivedKey) => {
          if (err) return reject(err);
          const hash = derivedKey.toString('hex');
          resolve(`${salt}:${HASH_CONFIG.iterations}:${hash}`);
        }
      );
    });
  }

  /**
   * Synchronous password hash for seeding and tests
   */
  static hashPasswordSync(password) {
    const salt = crypto.randomBytes(HASH_CONFIG.saltBytes).toString('hex');
    const derivedKey = crypto.pbkdf2Sync(
      password,
      salt,
      HASH_CONFIG.iterations,
      HASH_CONFIG.keyLength,
      HASH_CONFIG.digest
    );
    const hash = derivedKey.toString('hex');
    return `${salt}:${HASH_CONFIG.iterations}:${hash}`;
  }

  /**
   * Verifies a password against a stored PBKDF2 hash
   */
  static verifyPassword(password, storedHash) {
    return new Promise((resolve, reject) => {
      if (!storedHash || typeof storedHash !== 'string') {
        return resolve(false);
      }

      const parts = storedHash.split(':');
      if (parts.length !== 3) {
        return resolve(false);
      }

      const [salt, iterationsStr, originalHash] = parts;
      const iterations = parseInt(iterationsStr, 10);

      crypto.pbkdf2(
        password,
        salt,
        iterations,
        HASH_CONFIG.keyLength,
        HASH_CONFIG.digest,
        (err, derivedKey) => {
          if (err) return reject(err);
          const derivedHash = derivedKey.toString('hex');
          const isMatch = crypto.timingSafeEqual(
            Buffer.from(derivedHash, 'utf8'),
            Buffer.from(originalHash, 'utf8')
          );
          resolve(isMatch);
        }
      );
    });
  }

  /**
   * Synchronous password verification
   */
  static verifyPasswordSync(password, storedHash) {
    if (!storedHash || typeof storedHash !== 'string') return false;
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [salt, iterationsStr, originalHash] = parts;
    const iterations = parseInt(iterationsStr, 10);

    const derivedKey = crypto.pbkdf2Sync(
      password,
      salt,
      iterations,
      HASH_CONFIG.keyLength,
      HASH_CONFIG.digest
    );
    const derivedHash = derivedKey.toString('hex');
    return crypto.timingSafeEqual(
      Buffer.from(derivedHash, 'utf8'),
      Buffer.from(originalHash, 'utf8')
    );
  }

  /**
   * Generates HMAC-SHA256 signature
   */
  static signHmac(data, secret) {
    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  /**
   * Timing-safe verification of HMAC signature
   */
  static verifyHmac(data, signature, secret) {
    const expected = this.signHmac(data, secret);
    if (expected.length !== signature.length) return false;
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'utf8'),
      Buffer.from(signature, 'utf8')
    );
  }

  /**
   * Generates MD5 / SHA256 checksum for payload fingerprinting
   */
  static checksum(data, algorithm = 'sha256') {
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash(algorithm).update(str).digest('hex');
  }

  /**
   * AES-256-GCM authenticated encryption
   */
  static encrypt(plaintext, secretKey) {
    const key = crypto.createHash('sha256').update(secretKey).digest();
    const iv = crypto.randomBytes(12); // 96-bit IV for GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

    const textToEncrypt = typeof plaintext === 'string' ? plaintext : JSON.stringify(plaintext);
    let encrypted = cipher.update(textToEncrypt, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag().toString('hex');
    return `${iv.toString('hex')}:${authTag}:${encrypted}`;
  }

  /**
   * AES-256-GCM authenticated decryption
   */
  static decrypt(encryptedPayload, secretKey) {
    const parts = encryptedPayload.split(':');
    if (parts.length !== 3) throw new Error('Invalid encrypted payload format');

    const [ivHex, authTagHex, encryptedHex] = parts;
    const key = crypto.createHash('sha256').update(secretKey).digest();
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    try {
      return JSON.parse(decrypted);
    } catch {
      return decrypted;
    }
  }
}

module.exports = CryptoUtils;
