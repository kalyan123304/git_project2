/**
 * NEXUSDIST - Distributed Skip Graph Protocol Engine
 * Implements Aspnes & Shah (2007) Skip Graphs.
 * Decentralized, self-balancing distributed data structure supporting
 * $O(\log N)$ point lookups, dynamic node joins, and range queries
 * without single points of failure using infinite random membership vectors.
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../utils/logger');
const logger = getLogger('dht:skipgraph');

class SkipGraphNode {
  constructor(key, value) {
    this.key = key;     // Numerical or lexicographical key
    this.value = value;
    this.membershipVector = this._generateMembershipVector();

    // Multilevel Left/Right routing tables: level -> node
    this.left = [];
    this.right = [];
  }

  _generateMembershipVector() {
    // Generate 64-bit random binary string
    const rand = crypto.randomBytes(8).toString('hex');
    let binStr = '';
    for (let i = 0; i < rand.length; i++) {
      binStr += parseInt(rand[i], 16).toString(2).padStart(4, '0');
    }
    return binStr;
  }

  hasSamePrefix(otherVector, level) {
    if (level === 0) return true;
    return this.membershipVector.slice(0, level) === otherVector.slice(0, level);
  }

  /**
   * Search for target key starting from this node
   */
  search(targetKey) {
    if (this.key === targetKey) {
      return { found: true, node: this };
    }

    let level = Math.max(this.left.length, this.right.length) - 1;

    // Search Left
    if (targetKey < this.key) {
      while (level >= 0) {
        const leftNode = this.left[level];
        if (leftNode && leftNode.key >= targetKey) {
          return leftNode.search(targetKey);
        }
        level--;
      }
    } else {
      // Search Right
      while (level >= 0) {
        const rightNode = this.right[level];
        if (rightNode && rightNode.key <= targetKey) {
          return rightNode.search(targetKey);
        }
        level--;
      }
    }

    return { found: false, closest: this };
  }

  /**
   * Range query: Find all nodes with key in [minKey, maxKey]
   */
  rangeQuery(minKey, maxKey, results = []) {
    if (this.key >= minKey && this.key <= maxKey) {
      results.push({ key: this.key, value: this.value });
    }

    if (this.key < maxKey && this.right[0]) {
      this.right[0].rangeQuery(minKey, maxKey, results);
    }

    return results;
  }
}

class SkipGraphCluster {
  constructor() {
    this.nodes = [];
  }

  insert(key, value) {
    const newNode = new SkipGraphNode(key, value);

    if (this.nodes.length === 0) {
      this.nodes.push(newNode);
      return newNode;
    }

    // Insert into doubly linked list at level 0
    this.nodes.push(newNode);
    this.nodes.sort((a, b) => (a.key < b.key ? -1 : 1));

    // Reconstruct level 0 pointers
    for (let i = 0; i < this.nodes.length; i++) {
      this.nodes[i].left[0] = i > 0 ? this.nodes[i - 1] : null;
      this.nodes[i].right[0] = i < this.nodes.length - 1 ? this.nodes[i + 1] : null;
    }

    // Build higher levels based on common membership vector prefix
    const maxLevel = 10;
    for (let lvl = 1; lvl < maxLevel; lvl++) {
      for (let i = 0; i < this.nodes.length; i++) {
        const cur = this.nodes[i];

        // Find nearest left with same prefix at lvl
        let leftPeer = null;
        for (let j = i - 1; j >= 0; j--) {
          if (cur.hasSamePrefix(this.nodes[j].membershipVector, lvl)) {
            leftPeer = this.nodes[j];
            break;
          }
        }
        cur.left[lvl] = leftPeer;

        // Find nearest right with same prefix at lvl
        let rightPeer = null;
        for (let j = i + 1; j < this.nodes.length; j++) {
          if (cur.hasSamePrefix(this.nodes[j].membershipVector, lvl)) {
            rightPeer = this.nodes[j];
            break;
          }
        }
        cur.right[lvl] = rightPeer;
      }
    }

    logger.info(`Inserted node '${key}' into Skip Graph (Cluster size: ${this.nodes.length})`);
    return newNode;
  }

  search(key) {
    if (this.nodes.length === 0) return null;
    return this.nodes[0].search(key);
  }

  rangeQuery(minKey, maxKey) {
    if (this.nodes.length === 0) return [];
    const first = this.nodes.find(n => n.key >= minKey) || this.nodes[0];
    return first.rangeQuery(minKey, maxKey, []);
  }
}

module.exports = {
  SkipGraphNode,
  SkipGraphCluster
};
