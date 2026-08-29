/**
 * NEXUSDIST - SPIFFE / SPIRE Workload Identity Authority
 * Issues cryptographically signed SPIFFE Verifiable Identity Documents (SVIDs)
 * for zero-trust microservice communication (`spiffe://nexusdist/ns/{ns}/sa/{sa}`).
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../utils/logger');
const logger = getLogger('security:spiffe');

class SPIFFEIdentity {
  constructor(trustDomain, namespace, serviceAccount) {
    this.trustDomain = trustDomain; // e.g. 'nexusdist.mesh'
    this.namespace = namespace;     // e.g. 'prod'
    this.serviceAccount = serviceAccount; // e.g. 'task-worker'
  }

  get spiffeId() {
    return `spiffe://${this.trustDomain}/ns/${this.namespace}/sa/${this.serviceAccount}`;
  }
}

class SPIREServer {
  constructor(trustDomain = 'nexusdist.mesh') {
    this.trustDomain = trustDomain;
    this.issuedSVIDs = new Map(); // spiffeId -> SVIDToken
    this.caSecret = crypto.randomBytes(32).toString('hex');
  }

  /**
   * Attest workload process and mint SVID
   */
  attestWorkload(namespace, serviceAccount, processMetadata = {}) {
    const identity = new SPIFFEIdentity(this.trustDomain, namespace, serviceAccount);
    const spiffeId = identity.spiffeId;

    const expiresAt = Date.now() + (3600 * 1000); // 1 hour SVID TTL
    const payload = JSON.stringify({ spiffeId, expiresAt, processMetadata });

    const signature = crypto.createHmac('sha256', this.caSecret).update(payload).digest('hex');
    const svidToken = Buffer.from(JSON.stringify({ payload: JSON.parse(payload), signature })).toString('base64');

    this.issuedSVIDs.set(spiffeId, { svidToken, expiresAt });
    logger.info(`Issued SPIFFE SVID for '${spiffeId}'`);
    return { spiffeId, svidToken, expiresAt };
  }

  /**
   * Validate SVID token presented in mTLS handshake
   */
  validateSVID(svidToken) {
    try {
      const decoded = JSON.parse(Buffer.from(svidToken, 'base64').toString('utf8'));
      const payloadStr = JSON.stringify(decoded.payload);
      const expectedSig = crypto.createHmac('sha256', this.caSecret).update(payloadStr).digest('hex');

      if (decoded.signature !== expectedSig) {
        return { valid: false, reason: 'Invalid SVID signature' };
      }

      if (Date.now() > decoded.payload.expiresAt) {
        return { valid: false, reason: 'SVID expired' };
      }

      return { valid: true, spiffeId: decoded.payload.spiffeId };
    } catch (err) {
      return { valid: false, reason: err.message };
    }
  }
}

module.exports = {
  SPIFFEIdentity,
  SPIREServer
};
