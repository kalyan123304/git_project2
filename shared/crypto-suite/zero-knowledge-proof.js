/**
 * NEXUSDIST - Zero-Knowledge Proof (ZKP) Engine
 * Implements non-interactive Schnorr Identification & Proof of Knowledge (Fiat-Shamir heuristic).
 * Allows client authentication without sending passwords or private keys across the wire.
 */

'use strict';

const crypto = require('crypto');

// Large safe prime and generator
const P = 2147483647n; // Modulus
const G = 7n;          // Generator

class ZeroKnowledgeProof {
  /**
   * Prover generates public key from secret key: $y = g^x \pmod p$
   */
  static generatePublicKey(secretX) {
    const x = BigInt(secretX);
    return this._modPow(G, x, P);
  }

  /**
   * Prover Step 1 & 2: Generate Non-Interactive Proof (Commitment + Challenge via Hash + Response)
   */
  static createProof(secretX) {
    const x = BigInt(secretX);
    const y = this.generatePublicKey(secretX);

    // Random nonce v
    const v = BigInt(crypto.randomBytes(4).readUInt32BE(0)) % (P - 1n);

    // Commitment: t = g^v mod p
    const t = this._modPow(G, v, P);

    // Fiat-Shamir Challenge: c = H(g || y || t)
    const hash = crypto.createHash('sha256')
      .update(`${G.toString()}:${y.toString()}:${t.toString()}`)
      .digest();
    const c = BigInt(hash.readUInt32BE(0)) % (P - 1n);

    // Response: r = v - c*x mod (p-1)
    const r = (v - (c * x) % (P - 1n) + (P - 1n)) % (P - 1n);

    return {
      publicKey: y.toString(),
      commitment: t.toString(),
      challenge: c.toString(),
      response: r.toString()
    };
  }

  /**
   * Verifier: Verify that $g^r \cdot y^c \equiv t \pmod p$
   */
  static verifyProof(proof) {
    const y = BigInt(proof.publicKey);
    const t = BigInt(proof.commitment);
    const c = BigInt(proof.challenge);
    const r = BigInt(proof.response);

    // Recompute challenge to verify Fiat-Shamir integrity
    const hash = crypto.createHash('sha256')
      .update(`${G.toString()}:${y.toString()}:${t.toString()}`)
      .digest();
    const expectedC = BigInt(hash.readUInt32BE(0)) % (P - 1n);

    if (c !== expectedC) return false;

    // Verify equation: g^r * y^c mod p == t
    const gr = this._modPow(G, r, P);
    const yc = this._modPow(y, c, P);
    const lhs = (gr * yc) % P;

    return lhs === t;
  }

  static _modPow(base, exponent, modulus) {
    if (modulus === 1n) return 0n;
    let result = 1n;
    base = base % modulus;
    while (exponent > 0n) {
      if (exponent % 2n === 1n) result = (result * base) % modulus;
      exponent = exponent / 2n;
      base = (base * base) % modulus;
    }
    return result;
  }
}

module.exports = ZeroKnowledgeProof;
