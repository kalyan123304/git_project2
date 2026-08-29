/**
 * NEXUSDIST - Shamir's Secret Sharing ($k$-of-$n$ Threshold Cryptography)
 * Splits a master secret key into $n$ distinct shares such that any $k$ shares
 * can reconstruct the secret via Lagrange polynomial interpolation,
 * while $k-1$ shares reveal zero information.
 */

'use strict';

const crypto = require('crypto');

// Large Mersenne Prime for Galois Field GF(p)
const PRIME = 2147483647n; // 2^31 - 1

class ThresholdCrypto {
  /**
   * Split an integer secret into n shares with threshold k
   */
  static splitSecret(secretInt, n = 5, k = 3) {
    if (k > n) throw new Error('Threshold k cannot exceed total shares n');
    const secret = BigInt(secretInt) % PRIME;

    // Generate random polynomial coefficients: f(x) = secret + a_1*x + a_2*x^2 + ... + a_{k-1}*x^{k-1}
    const coefficients = [secret];
    for (let i = 1; i < k; i++) {
      const randBytes = crypto.randomBytes(4).readUInt32BE(0);
      coefficients.push(BigInt(randBytes) % PRIME);
    }

    const shares = [];
    for (let x = 1n; x <= BigInt(n); x++) {
      let y = 0n;
      let xPower = 1n;

      for (let i = 0; i < k; i++) {
        y = (y + (coefficients[i] * xPower)) % PRIME;
        xPower = (xPower * x) % PRIME;
      }

      shares.push({ x: Number(x), y: y.toString() });
    }

    return { threshold: k, totalShares: n, shares };
  }

  /**
   * Reconstruct secret from k shares using Lagrange Interpolation:
   * $f(0) = \sum_{i=1}^k y_i \cdot \ell_i(0)$
   */
  static reconstructSecret(shares) {
    if (!shares || shares.length === 0) throw new Error('At least one share required');

    let secret = 0n;
    const k = shares.length;

    for (let i = 0; i < k; i++) {
      const xi = BigInt(shares[i].x);
      const yi = BigInt(shares[i].y);

      let numerator = 1n;
      let denominator = 1n;

      for (let j = 0; j < k; j++) {
        if (i === j) continue;
        const xj = BigInt(shares[j].x);

        numerator = (numerator * (-xj)) % PRIME;
        denominator = (denominator * (xi - xj)) % PRIME;
      }

      // Modular inverse of denominator modulo PRIME via Fermat's Little Theorem: d^(p-2) mod p
      const invDenominator = this._modInverse(denominator, PRIME);
      const lagrangeBasis = (numerator * invDenominator) % PRIME;

      secret = (secret + (yi * lagrangeBasis)) % PRIME;
    }

    // Ensure positive remainder
    secret = (secret % PRIME + PRIME) % PRIME;
    return Number(secret);
  }

  static _modInverse(a, m) {
    let g = this._extGCD(a, m);
    return (g.x % m + m) % m;
  }

  static _extGCD(a, b) {
    a = (a % b + b) % b;
    let [old_r, r] = [a, b];
    let [old_s, s] = [1n, 0n];

    while (r !== 0n) {
      const quotient = old_r / r;
      [old_r, r] = [r, old_r - quotient * r];
      [old_s, s] = [s, old_s - quotient * s];
    }

    return { gcd: old_r, x: old_s };
  }
}

module.exports = ThresholdCrypto;
