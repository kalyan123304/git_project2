/**
 * NEXUSDIST - Hierarchical Multi-Granularity Locking (MGL) Engine
 * Implements standard database lock hierarchies (Database -> Table -> Page -> Tuple)
 * with Intent Shared (IS), Intent Exclusive (IX), Shared (S), Shared-Intent-Exclusive (SIX), and Exclusive (X).
 */

'use strict';

const LockType = {
  IS: 'IS',   // Intent Shared
  IX: 'IX',   // Intent Exclusive
  S: 'S',     // Shared
  SIX: 'SIX', // Shared + Intent Exclusive
  X: 'X'      // Exclusive
};

// Lock Compatibility Matrix: [Existing][Requested] -> boolean
const COMPATIBILITY = {
  [LockType.IS]:  { [LockType.IS]: true,  [LockType.IX]: true,  [LockType.S]: true,  [LockType.SIX]: true,  [LockType.X]: false },
  [LockType.IX]:  { [LockType.IS]: true,  [LockType.IX]: true,  [LockType.S]: false, [LockType.SIX]: false, [LockType.X]: false },
  [LockType.S]:   { [LockType.IS]: true,  [LockType.IX]: false, [LockType.S]: true,  [LockType.SIX]: false, [LockType.X]: false },
  [LockType.SIX]: { [LockType.IS]: true,  [LockType.IX]: false, [LockType.S]: false, [LockType.SIX]: false, [LockType.X]: false },
  [LockType.X]:   { [LockType.IS]: false, [LockType.IX]: false, [LockType.S]: false, [LockType.SIX]: false, [LockType.X]: false }
};

class MGLNode {
  constructor(name, parent = null) {
    this.name = name;
    this.parent = parent;
    this.children = new Map();
    this.locks = new Map(); // txId -> LockType
  }

  addChild(childNode) {
    childNode.parent = this;
    this.children.set(childNode.name, childNode);
    return childNode;
  }
}

class MultiGranularityLockManager {
  constructor() {
    this.root = new MGLNode('DATABASE');
    this.txLocks = new Map(); // txId -> Set(MGLNode)
  }

  isCompatible(node, requestedType, txId) {
    for (const [holderTxId, heldType] of node.locks.entries()) {
      if (holderTxId !== txId) {
        if (!COMPATIBILITY[heldType][requestedType]) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Acquire hierarchical lock following top-down intent protocol
   */
  acquire(txId, targetNode, lockType) {
    // 1. Traverse up ancestor chain to verify/acquire necessary Intent locks
    const ancestors = [];
    let cur = targetNode.parent;
    while (cur) {
      ancestors.unshift(cur);
      cur = cur.parent;
    }

    const intentType = (lockType === LockType.X || lockType === LockType.IX) ? LockType.IX : LockType.IS;

    for (const ancestor of ancestors) {
      if (!ancestor.locks.has(txId)) {
        if (!this.isCompatible(ancestor, intentType, txId)) {
          throw new Error(`Lock conflict on ancestor ${ancestor.name} for tx ${txId}`);
        }
        ancestor.locks.set(txId, intentType);
        this._recordTxLock(txId, ancestor);
      }
    }

    // 2. Lock target node
    if (!this.isCompatible(targetNode, lockType, txId)) {
      throw new Error(`Lock conflict on node ${targetNode.name} for tx ${txId}`);
    }

    targetNode.locks.set(txId, lockType);
    this._recordTxLock(txId, targetNode);
    return { success: true, node: targetNode.name, lockType };
  }

  _recordTxLock(txId, node) {
    if (!this.txLocks.has(txId)) {
      this.txLocks.set(txId, new Set());
    }
    this.txLocks.get(txId).add(node);
  }

  releaseAll(txId) {
    const nodes = this.txLocks.get(txId) || new Set();
    for (const node of nodes) {
      node.locks.delete(txId);
    }
    this.txLocks.delete(txId);
  }
}

module.exports = {
  LockType,
  MGLNode,
  MultiGranularityLockManager
};
