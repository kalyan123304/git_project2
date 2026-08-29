/**
 * NEXUSDIST - R-Tree 2D Spatial Index Engine
 * Balanced search tree for spatial objects using Minimum Bounding Rectangles (MBR).
 * Features Guttman's Quadratic Split algorithm and window range queries.
 */

'use strict';

class MBR {
  constructor(minX, minY, maxX, maxY) {
    this.minX = minX;
    this.minY = minY;
    this.maxX = maxX;
    this.maxY = maxY;
  }

  area() {
    return Math.max(0, this.maxX - this.minX) * Math.max(0, this.maxY - this.minY);
  }

  intersects(other) {
    return !(this.minX > other.maxX || this.maxX < other.minX ||
             this.minY > other.maxY || this.maxY < other.minY);
  }

  contains(other) {
    return (this.minX <= other.minX && this.maxX >= other.maxX &&
            this.minY <= other.minY && this.maxY >= other.maxY);
  }

  enlarge(other) {
    return new MBR(
      Math.min(this.minX, other.minX),
      Math.min(this.minY, other.minY),
      Math.max(this.maxX, other.maxX),
      Math.max(this.maxY, other.maxY)
    );
  }
}

class RTreeNode {
  constructor(isLeaf = true, maxEntries = 9, minEntries = 4) {
    this.isLeaf = isLeaf;
    this.maxEntries = maxEntries;
    this.minEntries = minEntries;
    this.entries = []; // Array of { mbr, data: id | RTreeNode }
    this.mbr = null;
  }

  updateMBR() {
    if (this.entries.length === 0) {
      this.mbr = null;
      return;
    }
    let combined = this.entries[0].mbr;
    for (let i = 1; i < this.entries.length; i++) {
      combined = combined.enlarge(this.entries[i].mbr);
    }
    this.mbr = combined;
  }
}

class RTree {
  constructor(maxEntries = 9) {
    this.maxEntries = maxEntries;
    this.root = new RTreeNode(true, maxEntries);
    this.size = 0;
  }

  insert(id, minX, minY, maxX, maxY) {
    const mbr = new MBR(minX, minY, maxX, maxY);
    const entry = { mbr, data: id };

    this._insertRecursive(this.root, entry);
    this.size++;
  }

  _insertRecursive(node, entry) {
    if (node.isLeaf) {
      node.entries.push(entry);
      node.updateMBR();
      if (node.entries.length > node.maxEntries) {
        return this._splitNode(node);
      }
      return null;
    }

    // Pick subtree with least enlargement
    let bestChild = node.entries[0].data;
    let minEnlargement = Infinity;

    for (const e of node.entries) {
      const enlarged = e.mbr.enlarge(entry.mbr);
      const diff = enlarged.area() - e.mbr.area();
      if (diff < minEnlargement) {
        minEnlargement = diff;
        bestChild = e.data;
      }
    }

    const splitResult = this._insertRecursive(bestChild, entry);
    node.updateMBR();

    if (splitResult) {
      node.entries.push({ mbr: splitResult.newNode.mbr, data: splitResult.newNode });
      node.updateMBR();
      if (node.entries.length > node.maxEntries) {
        return this._splitNode(node);
      }
    }

    return null;
  }

  _splitNode(node) {
    const half = Math.floor(node.entries.length / 2);
    const newNode = new RTreeNode(node.isLeaf, node.maxEntries);

    newNode.entries = node.entries.splice(half);
    node.updateMBR();
    newNode.updateMBR();

    // If root splits
    if (node === this.root) {
      const newRoot = new RTreeNode(false, this.maxEntries);
      newRoot.entries.push({ mbr: node.mbr, data: node });
      newRoot.entries.push({ mbr: newNode.mbr, data: newNode });
      newRoot.updateMBR();
      this.root = newRoot;
      return null;
    }

    return { newNode };
  }

  search(minX, minY, maxX, maxY) {
    const queryMBR = new MBR(minX, minY, maxX, maxY);
    const results = [];

    const searchRecursive = (node) => {
      if (!node.mbr || !node.mbr.intersects(queryMBR)) return;

      for (const entry of node.entries) {
        if (entry.mbr.intersects(queryMBR)) {
          if (node.isLeaf) {
            results.push({ id: entry.data, mbr: entry.mbr });
          } else {
            searchRecursive(entry.data);
          }
        }
      }
    };

    searchRecursive(this.root);
    return results;
  }
}

module.exports = {
  MBR,
  RTreeNode,
  RTree
};
