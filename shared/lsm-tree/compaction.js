/**
 * NEXUSDIST - LSM-Tree Compaction & Merge Engine
 * Performs multi-way merge sort across SSTables to purge deleted tombstones,
 * coalesce overwritten keys, and maintain leveled storage hierarchy (Level 0 -> Level N).
 */

'use strict';

const { SSTable } = require('./sstable');
const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

class CompactionEngine {
  constructor(options = {}) {
    this.logger = getLogger('lsm:compaction');
    this.maxLevel0Tables = options.maxLevel0Tables || 4;
    this.levelSizeMultiplier = options.levelSizeMultiplier || 10;
    this.isCompacting = false;
  }

  /**
   * Multi-way merge sort across an array of SSTables
   */
  mergeSSTables(tables, targetLevel) {
    if (!tables || tables.length === 0) return [];

    this.logger.info(`Starting multi-way merge compaction for ${tables.length} SSTables into Level ${targetLevel}`);

    // Collect all entries from participating tables
    const allTableEntries = tables.map(t => t.getAllEntries());
    const pointers = new Array(allTableEntries.length).fill(0);
    const mergedEntries = [];

    // Min-heap or pointer scan for multi-way merge
    while (true) {
      let smallestKey = null;
      let winningTableIdx = -1;
      let winningTimestamp = -1;

      // Find the smallest key across all active pointers
      for (let i = 0; i < allTableEntries.length; i++) {
        const ptr = pointers[i];
        if (ptr < allTableEntries[i].length) {
          const entry = allTableEntries[i][ptr];
          if (smallestKey === null || entry.key < smallestKey) {
            smallestKey = entry.key;
            winningTableIdx = i;
            winningTimestamp = entry.timestamp;
          } else if (entry.key === smallestKey) {
            // Overwrite resolution: keep the newer timestamp
            if (entry.timestamp > winningTimestamp) {
              winningTableIdx = i;
              winningTimestamp = entry.timestamp;
            }
          }
        }
      }

      if (smallestKey === null) {
        break; // All tables exhausted
      }

      // Advance all pointers that have the matching smallestKey
      let chosenEntry = null;
      for (let i = 0; i < allTableEntries.length; i++) {
        const ptr = pointers[i];
        if (ptr < allTableEntries[i].length && allTableEntries[i][ptr].key === smallestKey) {
          if (i === winningTableIdx) {
            chosenEntry = allTableEntries[i][ptr];
          }
          pointers[i]++;
        }
      }

      // If at the deepest level and entry is deleted tombstone, we can drop it
      if (targetLevel > 2 && chosenEntry.deleted) {
        continue;
      }

      mergedEntries.push(chosenEntry);
    }

    // Split merged entries into bounded new SSTables
    const targetTableSize = 500;
    const newTables = [];
    for (let i = 0; i < mergedEntries.length; i += targetTableSize) {
      const chunk = mergedEntries.slice(i, i + targetTableSize);
      if (chunk.length > 0) {
        const table = new SSTable({
          id: prefixedId(`sst_L${targetLevel}`),
          level: targetLevel,
          sortedEntries: chunk
        });
        newTables.push(table);
      }
    }

    this.logger.info(`Compaction completed: produced ${newTables.length} SSTables with ${mergedEntries.length} entries`);
    return newTables;
  }

  /**
   * Evaluate if compaction is needed for a level
   */
  shouldCompact(levels) {
    if (!levels) return false;
    const l0 = levels.get(0) || [];
    return l0.length >= this.maxLevel0Tables;
  }
}

module.exports = CompactionEngine;
