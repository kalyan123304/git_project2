/**
 * Unit Tests - Merkle Tree and Anti-Entropy Replication Sync
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { MerkleTree, AntiEntropySyncEngine } = require('../../shared/merkle-tree');

describe('Merkle Tree Anti-Entropy Sync Tests', () => {
  it('should generate consistent root hash for identical datasets', () => {
    const data1 = [{ key: 'k1', value: 'v1' }, { key: 'k2', value: 'v2' }, { key: 'k3', value: 'v3' }];
    const data2 = [{ key: 'k3', value: 'v3' }, { key: 'k1', value: 'v1' }, { key: 'k2', value: 'v2' }];

    const tree1 = new MerkleTree(data1);
    const tree2 = new MerkleTree(data2);

    expect(tree1.getRootHash()).toBe(tree2.getRootHash());
    expect(tree1.getRootHash()).toBeTruthy();
  });

  it('should generate different root hash when any leaf changes', () => {
    const data1 = [{ key: 'k1', value: 'v1' }, { key: 'k2', value: 'v2' }];
    const data2 = [{ key: 'k1', value: 'v1' }, { key: 'k2', value: 'v2_MODIFIED' }];

    const tree1 = new MerkleTree(data1);
    const tree2 = new MerkleTree(data2);

    const hash1 = tree1.getRootHash();
    const hash2 = tree2.getRootHash();
    expect(hash1 !== hash2).toBe(true);
  });

  it('should generate cryptographic audit proof and verify inclusion', () => {
    const data = [
      { key: 'user:1', value: 'alice' },
      { key: 'user:2', value: 'bob' },
      { key: 'user:3', value: 'carol' },
      { key: 'user:4', value: 'dave' }
    ];

    const tree = new MerkleTree(data);
    const proof = tree.getAuditProof('user:2');

    expect(proof).toBeTruthy();
    expect(tree.verifyProof('bob', proof, tree.getRootHash())).toBe(true);
    expect(tree.verifyProof('fake_tampered_data', proof, tree.getRootHash())).toBe(false);
  });

  it('AntiEntropySyncEngine should synchronize peer states via subtree diffs', () => {
    const nodeA = new AntiEntropySyncEngine('node-A');
    const nodeB = new AntiEntropySyncEngine('node-B');

    nodeA.put('config:timeout', '5000');
    nodeA.put('config:retries', '3');

    nodeB.put('config:timeout', '5000');
    nodeB.put('config:cluster_name', 'nexusdist-prod');

    const syncReport = nodeA.synchronizeWithPeer(nodeB);

    expect(syncReport.differencesFound).toBeGreaterThan(0);
    expect(nodeA.dataStore.get('config:cluster_name')).toBe('nexusdist-prod');
    expect(nodeB.dataStore.get('config:retries')).toBe('3');
    expect(nodeA.tree.getRootHash()).toBe(nodeB.tree.getRootHash());
  });
});
