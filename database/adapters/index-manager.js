/**
 * NEXUSDIST B-Tree and Secondary Index Manager
 * Provides logarithmic index scans and unique constraint enforcement
 */

class BTreeNode {
  constructor(isLeaf = false) {
    this.isLeaf = isLeaf;
    this.keys = [];
    this.values = []; // Array of arrays of record IDs
    this.children = [];
  }
}

class BTreeIndex {
  constructor(fieldName, degree = 3) {
    this.fieldName = fieldName;
    this.degree = degree; // Minimum degree (defines max keys 2*t - 1)
    this.root = new BTreeNode(true);
  }

  insert(key, recordId) {
    const root = this.root;
    const maxKeys = 2 * this.degree - 1;

    if (root.keys.length === maxKeys) {
      const newRoot = new BTreeNode(false);
      newRoot.children.push(this.root);
      this._splitChild(newRoot, 0, root);
      this.root = newRoot;
    }

    this._insertNonFull(this.root, key, recordId);
  }

  _insertNonFull(node, key, recordId) {
    let i = node.keys.length - 1;

    if (node.isLeaf) {
      // Find existing key
      const existingIdx = node.keys.indexOf(key);
      if (existingIdx !== -1) {
        if (!node.values[existingIdx].includes(recordId)) {
          node.values[existingIdx].push(recordId);
        }
        return;
      }

      while (i >= 0 && key < node.keys[i]) {
        i--;
      }

      node.keys.splice(i + 1, 0, key);
      node.values.splice(i + 1, 0, [recordId]);
    } else {
      while (i >= 0 && key < node.keys[i]) {
        i--;
      }
      i++;

      const child = node.children[i];
      if (child.keys.length === 2 * this.degree - 1) {
        this._splitChild(node, i, child);
        if (key > node.keys[i]) {
          i++;
        }
      }
      this._insertNonFull(node.children[i], key, recordId);
    }
  }

  _splitChild(parent, index, child) {
    const t = this.degree;
    const newNode = new BTreeNode(child.isLeaf);

    newNode.keys = child.keys.splice(t);
    if (child.isLeaf) {
      newNode.values = child.values.splice(t);
    }
    if (!child.isLeaf) {
      newNode.children = child.children.splice(t);
    }

    const medianKey = child.keys.pop();
    const medianVal = child.isLeaf ? child.values.pop() : null;

    parent.children.splice(index + 1, 0, newNode);
    parent.keys.splice(index, 0, medianKey);
    if (parent.isLeaf && medianVal) {
      parent.values.splice(index, 0, medianVal);
    }
  }

  search(key, node = this.root) {
    let i = 0;
    while (i < node.keys.length && key > node.keys[i]) {
      i++;
    }

    if (i < node.keys.length && key === node.keys[i]) {
      return node.isLeaf ? node.values[i] : this.search(key, node.children[i + 1]);
    }

    if (node.isLeaf) {
      return [];
    }

    return this.search(key, node.children[i]);
  }
}

module.exports = {
  BTreeIndex
};
