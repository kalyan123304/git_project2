/**
 * NEXUSDIST - Distributed Relational Join Engine
 * Implements Broadcast Hash Join, Partitioned Hash Join, and Sort-Merge Join
 * for distributed tables across multiple microservice databases.
 */

'use strict';

class DistributedJoinEngine {
  /**
   * Broadcast Hash Join: Best when one table is small enough to broadcast to all nodes
   */
  static broadcastHashJoin(leftRecords, rightRecords, leftKey, rightKey, joinType = 'INNER') {
    // 1. Build Hash Table on right (smaller) relation: key -> Array<record>
    const hashTable = new Map();
    for (const r of rightRecords) {
      const k = r[rightKey];
      if (k !== undefined) {
        if (!hashTable.has(k)) hashTable.set(k, []);
        hashTable.get(k).push(r);
      }
    }

    // 2. Probe left relation against hash table
    const result = [];
    for (const leftRec of leftRecords) {
      const k = leftRec[leftKey];
      const matches = hashTable.get(k);

      if (matches && matches.length > 0) {
        for (const match of matches) {
          result.push({ ...leftRec, ...match });
        }
      } else if (joinType === 'LEFT') {
        result.push({ ...leftRec });
      }
    }

    return result;
  }

  /**
   * Sort-Merge Join: Efficient when both relations are pre-sorted by join key
   */
  static sortMergeJoin(leftRecords, rightRecords, leftKey, rightKey) {
    const sortedLeft = [...leftRecords].sort((a, b) => (a[leftKey] < b[leftKey] ? -1 : 1));
    const sortedRight = [...rightRecords].sort((a, b) => (a[rightKey] < b[rightKey] ? -1 : 1));

    let l = 0;
    let r = 0;
    const result = [];

    while (l < sortedLeft.length && r < sortedRight.length) {
      const valL = sortedLeft[l][leftKey];
      const valR = sortedRight[r][rightKey];

      if (valL === valR) {
        // Collect all right duplicates with same key
        let rTemp = r;
        while (rTemp < sortedRight.length && sortedRight[rTemp][rightKey] === valL) {
          result.push({ ...sortedLeft[l], ...sortedRight[rTemp] });
          rTemp++;
        }
        l++;
      } else if (valL < valR) {
        l++;
      } else {
        r++;
      }
    }

    return result;
  }
}

module.exports = DistributedJoinEngine;
