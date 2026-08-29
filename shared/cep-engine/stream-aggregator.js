/**
 * NEXUSDIST - Streaming Approximate Algorithms (HyperLogLog & Count-Min Sketch)
 * High-speed $O(1)$ memory-bounded streaming data structures.
 * HyperLogLog estimates unique cardinalities with ~1.04/sqrt(m) error.
 * Count-Min Sketch estimates item frequencies in streaming RPC traffic.
 */

'use strict';

const crypto = require('crypto');

class HyperLogLog {
  constructor(b = 10) {
    this.b = b;                    // Number of register index bits (1024 registers)
    this.m = 1 << b;              // 2^b registers
    this.registers = new Uint8Array(this.m);

    // Alpha correction constants
    if (this.m === 16) this.alphaMM = 0.673 * this.m * this.m;
    else if (this.m === 32) this.alphaMM = 0.697 * this.m * this.m;
    else if (this.m === 64) this.alphaMM = 0.709 * this.m * this.m;
    else this.alphaMM = (0.7213 / (1 + 1.079 / this.m)) * this.m * this.m;
  }

  _hash(val) {
    const md5 = crypto.createHash('md5').update(String(val)).digest();
    return md5.readUInt32BE(0);
  }

  _countLeadingZeros(w) {
    let count = 1;
    while ((w & 0x80000000) === 0 && count <= 32) {
      count++;
      w <<= 1;
    }
    return count;
  }

  add(val) {
    const x = this._hash(val);
    const j = x >>> (32 - this.b); // Register index (first b bits)
    const w = (x << this.b) | (1 << (this.b - 1)); // Remaining bits
    const rho = this._countLeadingZeros(w);

    if (rho > this.registers[j]) {
      this.registers[j] = rho;
    }
  }

  cardinality() {
    let sum = 0;
    let zeroCount = 0;

    for (let i = 0; i < this.m; i++) {
      sum += Math.pow(2, -this.registers[i]);
      if (this.registers[i] === 0) zeroCount++;
    }

    let estimate = this.alphaMM / sum;

    // Linear Counting correction for small cardinalities
    if (estimate <= 2.5 * this.m) {
      if (zeroCount > 0) {
        estimate = this.m * Math.log(this.m / zeroCount);
      }
    }

    return Math.round(estimate);
  }
}

class CountMinSketch {
  constructor(width = 1000, depth = 5) {
    this.width = width;
    this.depth = depth;
    this.table = new Array(depth).fill(null).map(() => new Uint32Array(width));
  }

  _hash(val, seed) {
    const hash = crypto.createHash('md5').update(`${seed}:${val}`).digest();
    return hash.readUInt32BE(0) % this.width;
  }

  add(val, count = 1) {
    for (let d = 0; d < this.depth; d++) {
      const idx = this._hash(val, d);
      this.table[d][idx] += count;
    }
  }

  estimate(val) {
    let min = Infinity;
    for (let d = 0; d < this.depth; d++) {
      const idx = this._hash(val, d);
      min = Math.min(min, this.table[d][idx]);
    }
    return min === Infinity ? 0 : min;
  }
}

module.exports = {
  HyperLogLog,
  CountMinSketch
};
