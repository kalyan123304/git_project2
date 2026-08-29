/**
 * NEXUSDIST - Monkey LSM-Tree Leveled Bloom Filter Allocator
 * Implements Dayan, Athanassoulis & Idreos (SIGMOD 2017) Monkey Architecture.
 * Allocates bits-per-element exponentially across LSM levels ($L_0$ gets more bits, deeper levels get fewer bits),
 * reducing worst-case point lookup I/O cost by up to 50%-80%.
 */

'use strict';

class MonkeyBloomAllocator {
  constructor(levels = 5, totalBitsPerElement = 10, sizeRatio = 10) {
    this.levels = levels;
    this.totalBits = totalBitsPerElement;
    this.T = sizeRatio; // Size growth factor between levels (e.g. 10x)
    this.levelAllocations = [];
    this.calculateOptimalBits();
  }

  /**
   * Solve Monkey optimization: $b_i = b_{avg} + \log_2(T) \cdot \frac{L - 1 - 2i}{2}$
   */
  calculateOptimalBits() {
    this.levelAllocations = [];
    const L = this.levels;
    const logT = Math.log2(this.T);

    for (let i = 0; i < L; i++) {
      // Allocate more bits to shallower levels where small capacity yields massive false-positive reduction
      const delta = logT * ((L - 1 - 2 * i) / 2);
      const bitsForLevel = Math.max(2, Math.round(this.totalBits + delta));
      const falsePositiveRate = Math.pow(0.6185, bitsForLevel);

      this.levelAllocations.push({
        level: i,
        bitsPerElement: bitsForLevel,
        falsePositiveRate: Number(falsePositiveRate.toFixed(4)),
        capacityMultiplier: Math.pow(this.T, i)
      });
    }
  }

  getSnapshot() {
    return {
      levelsCount: this.levels,
      averageBitsPerElement: this.totalBits,
      sizeRatio: this.T,
      allocations: this.levelAllocations
    };
  }
}

module.exports = MonkeyBloomAllocator;
