/**
 * NEXUSDIST - B+ Tree Index Engine
 * High-performance B+ Tree implementation for multi-column indexing,
 * point lookups, and fast range scan queries with sorted leaf node linked lists.
 */

'use strict';

class BTreeNode {
  constructor(isLeaf = false, maxDegree = 6) {
    this.isLeaf = isLeaf;
    this.maxDegree = maxDegree; // Maximum keys in node
    this.keys = [];
    this.values = []; // In leaf: array of record pointers/IDs; in internal: child node pointers
    this.next = null; // Pointer to next leaf node for fast sequential range scans
    this.prev = null; // Pointer to prev leaf node
  }

  isFull() {
    return this.keys.length >= this.maxDegree;
  }

  findKeyIndex(key) {
    let low = 0;
    let high = this.keys.length - 1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (this.keys[mid] === key) {
        return mid;
      }
      if (this.keys[mid] < key) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return low;
  }
}

class BPlusTree {
  constructor(maxDegree = 6) {
    if (maxDegree < 3) {
      throw new Error('B+ Tree maxDegree must be >= 3');
    }
    this.maxDegree = maxDegree;
    this.root = new BTreeNode(true, maxDegree);
    this.size = 0;
  }

  insert(key, value) {
    const root = this.root;
    if (root.isFull()) {
      const newRoot = new BTreeNode(false, this.maxDegree);
      newRoot.values.push(this.root);
      this._splitChild(newRoot, 0, this.root);
      this.root = newRoot;
    }
    this._insertNonFull(this.root, key, value);
    this.size += 1;
  }

  _insertNonFull(node, key, value) {
    let i = node.keys.length - 1;

    if (node.isLeaf) {
      // Leaf node: insert key and value in sorted order
      while (i >= 0 && node.keys[i] > key) {
        node.keys[i + 1] = node.keys[i];
        node.values[i + 1] = node.values[i];
        i -= 1;
      }
      node.keys[i + 1] = key;
      node.values[i + 1] = value;
    } else {
      // Internal node: find child
      while (i >= 0 && node.keys[i] > key) {
        i -= 1;
      }
      i += 1;

      let child = node.values[i];
      if (child.isFull()) {
        this._splitChild(node, i, child);
        if (node.keys[i] < key) {
          i += 1;
        }
      }
      this._insertNonFull(node.values[i], key, value);
    }
  }

  _splitChild(parent, index, child) {
    const midIndex = Math.floor(this.maxDegree / 2);
    const newSibling = new BTreeNode(child.isLeaf, this.maxDegree);

    if (child.isLeaf) {
      newSibling.keys = child.keys.splice(midIndex);
      newSibling.values = child.values.splice(midIndex);

      newSibling.next = child.next;
      newSibling.prev = child;
      if (child.next) {
        child.next.prev = newSibling;
      }
      child.next = newSibling;

      parent.keys.splice(index, 0, newSibling.keys[0]);
      parent.values.splice(index + 1, 0, newSibling);
    } else {
      const upKey = child.keys[midIndex];
      newSibling.keys = child.keys.splice(midIndex + 1);
      newSibling.values = child.values.splice(midIndex + 1);
      child.keys.pop(); // Remove the promoted key from child

      parent.keys.splice(index, 0, upKey);
      parent.values.splice(index + 1, 0, newSibling);
    }
  }

  search(key) {
    let node = this.root;
    while (!node.isLeaf) {
      let idx = 0;
      while (idx < node.keys.length && key >= node.keys[idx]) {
        idx += 1;
      }
      node = node.values[idx];
    }

    for (let i = 0; i < node.keys.length; i++) {
      if (node.keys[i] === key) {
        return node.values[i];
      }
    }
    return null;
  }

  rangeSearch(minKey, maxKey, includeBounds = { min: true, max: true }) {
    const results = [];
    let node = this.root;

    // Navigate to lowest leaf node
    while (!node.isLeaf) {
      let idx = 0;
      while (idx < node.keys.length && minKey >= node.keys[idx]) {
        idx += 1;
      }
      node = node.values[idx];
    }

    let currentLeaf = node;
    let done = false;

    while (currentLeaf && !done) {
      for (let i = 0; i < currentLeaf.keys.length; i++) {
        const k = currentLeaf.keys[i];
        const minPass = includeBounds.min ? k >= minKey : k > minKey;
        const maxPass = includeBounds.max ? k <= maxKey : k < maxKey;

        if (minPass && maxPass) {
          results.push({ key: k, value: currentLeaf.values[i] });
        } else if (k > maxKey) {
          done = true;
          break;
        }
      }
      currentLeaf = currentLeaf.next;
    }

    return results;
  }

  getAll() {
    const results = [];
    let node = this.root;
    while (!node.isLeaf) {
      node = node.values[0];
    }

    let current = node;
    while (current) {
      for (let i = 0; i < current.keys.length; i++) {
        results.push({ key: current.keys[i], value: current.values[i] });
      }
      current = current.next;
    }
    return results;
  }

  getTreeHeight() {
    let height = 0;
    let node = this.root;
    while (node) {
      height += 1;
      node = node.isLeaf ? null : node.values[0];
    }
    return height;
  }

  clear() {
    this.root = new BTreeNode(true, this.maxDegree);
    this.size = 0;
  }
}

module.exports = {
  BTreeNode,
  BPlusTree
};
