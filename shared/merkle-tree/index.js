/**
 * NEXUSDIST - Merkle Tree and Anti-Entropy Replication Sync Engine
 * Implements Cryptographic Merkle Trees, Compact Hash Summaries,
 * Subtree Divergence Detection, and Fast Sync Diff Resolution for Distributed Replicas.
 */

'use strict';

const crypto = require('crypto');

class MerkleNode {
  constructor(hash, left = null, right = null, data = null, key = null) {
    this.hash = hash;
    this.left = left;
    this.right = right;
    this.data = data; // Leaf node data payload
    this.key = key;   // Leaf key identifier
    this.isLeaf = left === null && right === null;
  }
}

class MerkleTree {
  constructor(leaves = []) {
    this.root = null;
    this.leafMap = new Map(); // key -> MerkleNode
    if (leaves.length > 0) {
      this.buildFromLeaves(leaves);
    }
  }

  _hash(data) {
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash('sha256').update(str).digest('hex');
  }

  _combineHashes(leftHash, rightHash) {
    return crypto.createHash('sha256').update(leftHash + rightHash).digest('hex');
  }

  buildFromLeaves(leaves = []) {
    this.leafMap.clear();
    if (!leaves || leaves.length === 0) {
      this.root = null;
      return null;
    }

    // Sort leaves by key for deterministic tree shape
    const sortedLeaves = [...leaves].sort((a, b) => String(a.key || a.id).localeCompare(String(b.key || b.id)));

    let nodes = sortedLeaves.map(leaf => {
      const key = String(leaf.key || leaf.id || Math.random());
      const hash = this._hash(leaf.value !== undefined ? leaf.value : (leaf.data !== undefined ? leaf.data : leaf));
      const node = new MerkleNode(hash, null, null, leaf, key);
      this.leafMap.set(key, node);
      return node;
    });

    while (nodes.length > 1) {
      const nextLevel = [];
      for (let i = 0; i < nodes.length; i += 2) {
        const left = nodes[i];
        if (i + 1 < nodes.length) {
          const right = nodes[i + 1];
          const combinedHash = this._combineHashes(left.hash, right.hash);
          nextLevel.push(new MerkleNode(combinedHash, left, right));
        } else {
          // Odd leaf: duplicate or promote
          const combinedHash = this._combineHashes(left.hash, left.hash);
          nextLevel.push(new MerkleNode(combinedHash, left, left));
        }
      }
      nodes = nextLevel;
    }

    this.root = nodes[0];
    return this.root;
  }

  getRootHash() {
    return this.root ? this.root.hash : null;
  }

  getAuditProof(key) {
    if (!this.root || !this.leafMap.has(key)) return null;

    const proof = [];
    const targetNode = this.leafMap.get(key);

    const findPath = (current) => {
      if (!current) return false;
      if (current === targetNode) return true;

      if (current.left && findPath(current.left)) {
        proof.push({ position: 'right', hash: current.right ? current.right.hash : current.left.hash });
        return true;
      }

      if (current.right && findPath(current.right)) {
        proof.push({ position: 'left', hash: current.left ? current.left.hash : current.right.hash });
        return true;
      }

      return false;
    };

    findPath(this.root);
    return {
      key,
      leafHash: targetNode.hash,
      rootHash: this.root.hash,
      proof
    };
  }

  verifyProof(leafData, proof, expectedRootHash) {
    if (!proof || !Array.isArray(proof.proof)) return false;

    let currentHash = this._hash(leafData);
    for (const step of proof.proof) {
      if (step.position === 'right') {
        currentHash = this._combineHashes(currentHash, step.hash);
      } else {
        currentHash = this._combineHashes(step.hash, currentHash);
      }
    }

    return currentHash === expectedRootHash;
  }

  /**
   * Compares two Merkle Trees and pinpoints divergent subtrees and keys.
   */
  static findDifferences(treeA, treeB) {
    const diffKeys = [];
    const allKeysA = Array.from(treeA.leafMap.keys());
    const allKeysB = Array.from(treeB.leafMap.keys());
    const unionKeys = new Set([...allKeysA, ...allKeysB]);

    for (const k of unionKeys) {
      const nodeA = treeA.leafMap.get(k);
      const nodeB = treeB.leafMap.get(k);

      if (!nodeA && nodeB) {
        diffKeys.push({ key: k, status: 'MISSING', missingIn: 'A', data: nodeB.data });
      } else if (nodeA && !nodeB) {
        diffKeys.push({ key: k, status: 'MISSING', missingIn: 'B', data: nodeA.data });
      } else if (nodeA.hash !== nodeB.hash) {
        diffKeys.push({ key: k, status: 'MODIFIED', nodeA: nodeA.data, nodeB: nodeB.data });
      }
    }

    return diffKeys;
  }
}

class AntiEntropySyncEngine {
  constructor(nodeId = 'node-1') {
    this.nodeId = nodeId;
    this.tree = new MerkleTree();
    this.dataStore = new Map();
  }

  put(key, value) {
    this.dataStore.set(key, value);
    this._rebuildTree();
  }

  delete(key) {
    this.dataStore.delete(key);
    this._rebuildTree();
  }

  _rebuildTree() {
    const leaves = [];
    for (const [key, value] of this.dataStore.entries()) {
      leaves.push({ key, value });
    }
    this.tree.buildFromLeaves(leaves);
  }

  getTreeSummary() {
    return {
      nodeId: this.nodeId,
      rootHash: this.tree.getRootHash(),
      itemCount: this.dataStore.size
    };
  }

  synchronizeWithPeer(peerEngine) {
    const diffs = MerkleTree.findDifferences(this.tree, peerEngine.tree);
    const syncActions = [];

    for (const diff of diffs) {
      const localVal = this.dataStore.get(diff.key);
      const remoteVal = peerEngine.dataStore.get(diff.key);

      if (localVal !== undefined && remoteVal === undefined) {
        peerEngine.put(diff.key, localVal);
        syncActions.push({ key: diff.key, action: 'PUSHED_TO_PEER' });
      } else if (localVal === undefined && remoteVal !== undefined) {
        this.put(diff.key, remoteVal);
        syncActions.push({ key: diff.key, action: 'PULLED_FROM_PEER' });
      } else if (localVal !== remoteVal) {
        peerEngine.put(diff.key, localVal);
        syncActions.push({ key: diff.key, action: 'RESOLVED_LWW' });
      }
    }

    return {
      differencesFound: diffs.length,
      actionsExecuted: syncActions,
      syncedRootHash: this.tree.getRootHash()
    };
  }
}

module.exports = {
  MerkleNode,
  MerkleTree,
  AntiEntropySyncEngine
};
