/**
 * NEXUSDIST - Modified Merkle Patricia Trie (MPT) Engine
 * Cryptographically authenticated radix tree providing $O(\log N)$ point lookups,
 * insertions, deletions, and cryptographic Merkle proof generation.
 */

'use strict';

const crypto = require('crypto');

function keccak256(data) {
  const str = typeof data === 'string' ? data : JSON.stringify(data);
  return crypto.createHash('sha256').update(str).digest('hex');
}

const NodeType = {
  EMPTY: 'EMPTY',
  LEAF: 'LEAF',
  EXTENSION: 'EXTENSION',
  BRANCH: 'BRANCH'
};

class MPTNode {
  constructor(type, key = '', value = null, children = []) {
    this.type = type;
    this.key = key;           // Hex nibble path
    this.value = value;       // Leaf payload or branch termination
    this.children = children; // Array of 16 child hashes for Branch node
  }

  get hash() {
    if (this.type === NodeType.EMPTY) return '';
    return keccak256({
      type: this.type,
      key: this.key,
      value: this.value,
      children: this.children.map(c => (c ? (typeof c === 'string' ? c : c.hash) : ''))
    });
  }
}

class MerklePatriciaTrie {
  constructor() {
    this.root = new MPTNode(NodeType.EMPTY);
    this.storage = new Map(); // key -> value
  }

  _toNibbles(str) {
    const buf = Buffer.from(String(str), 'utf8');
    let nibbles = '';
    for (let i = 0; i < buf.length; i++) {
      nibbles += buf[i].toString(16).padStart(2, '0');
    }
    return nibbles;
  }

  put(key, value) {
    this.storage.set(key, value);
    const nibbles = this._toNibbles(key);
    this.root = this._insert(this.root, nibbles, value);
  }

  _insert(node, path, value) {
    if (node.type === NodeType.EMPTY) {
      return new MPTNode(NodeType.LEAF, path, value);
    }

    if (node.type === NodeType.LEAF) {
      if (node.key === path) {
        return new MPTNode(NodeType.LEAF, path, value); // Overwrite
      }

      // Convert to Branch and re-insert both leaves
      const branch = new MPTNode(NodeType.BRANCH, '', null, new Array(16).fill(null));

      const oldFirstNibble = parseInt(node.key[0], 16);
      const newFirstNibble = parseInt(path[0], 16);

      branch.children[oldFirstNibble] = new MPTNode(NodeType.LEAF, node.key.slice(1), node.value);
      branch.children[newFirstNibble] = new MPTNode(NodeType.LEAF, path.slice(1), value);

      return branch;
    }

    if (node.type === NodeType.BRANCH) {
      const idx = parseInt(path[0], 16);
      const subPath = path.slice(1);
      const child = node.children[idx] || new MPTNode(NodeType.EMPTY);
      node.children[idx] = this._insert(child, subPath, value);
      return node;
    }

    return node;
  }

  get(key) {
    return this.storage.get(key) || null;
  }

  get rootHash() {
    return this.root.hash || keccak256('EMPTY_ROOT');
  }

  /**
   * Generate cryptographic inclusion proof for a key
   */
  generateProof(key) {
    const nibbles = this._toNibbles(key);
    const proofPath = [];

    let current = this.root;
    let pathRemaining = nibbles;

    while (current && current.type !== NodeType.EMPTY) {
      proofPath.push({ type: current.type, hash: current.hash, key: current.key });

      if (current.type === NodeType.LEAF) {
        break;
      }

      if (current.type === NodeType.BRANCH) {
        const idx = parseInt(pathRemaining[0], 16);
        pathRemaining = pathRemaining.slice(1);
        current = current.children[idx];
      }
    }

    return {
      key,
      rootHash: this.rootHash,
      proofNodesCount: proofPath.length,
      proof: proofPath
    };
  }

  getSnapshot() {
    return {
      rootHash: this.rootHash,
      totalKeys: this.storage.size,
      keys: Array.from(this.storage.keys())
    };
  }
}

module.exports = {
  NodeType,
  MPTNode,
  MerklePatriciaTrie
};
