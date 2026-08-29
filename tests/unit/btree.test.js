/**
 * Unit Tests - B+ Tree Database Indexing Engine
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { BPlusTree } = require('../../database/adapters/btree');

describe('B+ Tree Index Engine Tests', () => {
  it('should insert keys and perform fast point lookups', () => {
    const tree = new BPlusTree(4);
    tree.insert(10, 'record_10');
    tree.insert(20, 'record_20');
    tree.insert(5, 'record_5');

    expect(tree.search(10)).toBe('record_10');
    expect(tree.search(20)).toBe('record_20');
    expect(tree.search(5)).toBe('record_5');
    expect(tree.search(999)).toBe(null);
  });

  it('should split nodes on capacity overflow and maintain sorted leaf list', () => {
    const tree = new BPlusTree(4);
    for (let i = 1; i <= 50; i++) {
      tree.insert(i, `val_${i}`);
    }

    expect(tree.size).toBe(50);
    expect(tree.getTreeHeight()).toBeGreaterThan(1);

    for (let i = 1; i <= 50; i++) {
      expect(tree.search(i)).toBe(`val_${i}`);
    }
  });

  it('should execute efficient sorted range scans', () => {
    const tree = new BPlusTree(4);
    for (let i = 10; i <= 100; i += 10) {
      tree.insert(i, `val_${i}`);
    }

    const range = tree.rangeSearch(30, 70);
    expect(range.length).toBe(5); // 30, 40, 50, 60, 70
    expect(range[0].key).toBe(30);
    expect(range[range.length - 1].key).toBe(70);
  });

  it('getAll should return all items in strictly ascending sorted order', () => {
    const tree = new BPlusTree(4);
    const unsorted = [45, 12, 89, 3, 23, 78, 56, 91, 14];
    unsorted.forEach(k => tree.insert(k, `rec_${k}`));

    const all = tree.getAll();
    expect(all.length).toBe(unsorted.length);

    for (let i = 0; i < all.length - 1; i++) {
      expect(all[i].key).toBeLessThan(all[i + 1].key);
    }
  });
});
