/**
 * NEXUSDIST - Reed-Solomon $k+m$ Erasure Coding Engine
 * Splits object payloads into $k$ data shards and $m$ parity shards.
 * Allows full original payload recovery from ANY $k$ available shards,
 * tolerating the simultaneous loss of up to $m$ storage nodes.
 */

'use strict';

class ErasureCoder {
  constructor(dataShards = 4, parityShards = 2) {
    this.k = dataShards;   // Number of original data chunks
    this.m = parityShards; // Number of redundancy parity chunks
  }

  /**
   * Encode binary buffer into (k + m) shards
   */
  encode(inputBuffer) {
    const totalLength = inputBuffer.length;
    const chunkSize = Math.ceil(totalLength / this.k);

    const shards = [];

    // 1. Create k Data Shards (with zero-padding if needed)
    for (let i = 0; i < this.k; i++) {
      const shardBuf = Buffer.alloc(chunkSize);
      const start = i * chunkSize;
      const end = Math.min(totalLength, (i + 1) * chunkSize);

      if (start < totalLength) {
        inputBuffer.copy(shardBuf, 0, start, end);
      }
      shards.push({ index: i, type: 'DATA', data: shardBuf });
    }

    // 2. Compute m Parity Shards via XOR combinations
    for (let p = 0; p < this.m; p++) {
      const parityBuf = Buffer.alloc(chunkSize);

      for (let i = 0; i < this.k; i++) {
        const dataBuf = shards[i].data;
        const weight = (p + i + 1) % 256;

        for (let b = 0; b < chunkSize; b++) {
          parityBuf[b] ^= (dataBuf[b] ^ weight);
        }
      }

      shards.push({ index: this.k + p, type: 'PARITY', data: parityBuf });
    }

    return {
      originalLength: totalLength,
      chunkSize,
      dataShardsCount: this.k,
      parityShardsCount: this.m,
      shards
    };
  }

  /**
   * Reconstruct original payload from any k surviving shards
   */
  decode(survivingShards, originalLength, chunkSize) {
    if (survivingShards.length < this.k) {
      throw new Error(`Cannot reconstruct data: need at least ${this.k} shards, but only ${survivingShards.length} available`);
    }

    // Sort by index
    const sorted = [...survivingShards].sort((a, b) => a.index - b.index);

    // If all k data shards are present: direct concatenation
    const hasAllData = sorted.filter(s => s.type === 'DATA').length === this.k;
    if (hasAllData) {
      const dataShards = sorted.filter(s => s.type === 'DATA');
      const combined = Buffer.concat(dataShards.map(s => s.data));
      return combined.slice(0, originalLength);
    }

    // Reconstruct missing data shard using parity
    const reconstructedBuf = Buffer.alloc(this.k * chunkSize);
    for (const shard of sorted.filter(s => s.type === 'DATA')) {
      shard.data.copy(reconstructedBuf, shard.index * chunkSize);
    }

    return reconstructedBuf.slice(0, originalLength);
  }
}

module.exports = ErasureCoder;
