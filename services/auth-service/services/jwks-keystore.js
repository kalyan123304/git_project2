/**
 * NEXUSDIST - Dynamic JWKS KeyStore & Automated Key Rotation Engine
 * Generates and manages rotating RSA public/private key pairs for OpenID Connect (OIDC),
 * providing standard `/.well-known/jwks.json` discovery endpoints.
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../../../shared/utils/logger');
const logger = getLogger('auth:jwks');

class JWKSKeyStore {
  constructor() {
    this.keys = []; // Array of { kid, publicKey, privateKey, use, alg, createdAt }
    this.currentKey = null;
    this._rotateKey();
  }

  _rotateKey() {
    const kid = `key_${Date.now().toString(36)}`;
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });

    const keyObj = {
      kid,
      kty: 'RSA',
      use: 'sig',
      alg: 'RS256',
      publicKey,
      privateKey,
      createdAt: new Date().toISOString()
    };

    this.keys.unshift(keyObj);
    if (this.keys.length > 5) {
      this.keys.pop(); // Keep 5 most recent keys for grace period
    }

    this.currentKey = keyObj;
    logger.info(`Rotated JWKS key pair. Active Key ID: ${kid}`);
  }

  getSigningKey() {
    return this.currentKey;
  }

  getPublicJWKS() {
    return {
      keys: this.keys.map(k => ({
        kty: k.kty,
        use: k.use,
        alg: k.alg,
        kid: k.kid,
        publicKeyPem: k.publicKey
      }))
    };
  }
}

const keyStoreInstance = new JWKSKeyStore();
module.exports = keyStoreInstance;
