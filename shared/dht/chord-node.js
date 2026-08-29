/**
 * NEXUSDIST - Chord Distributed Hash Table (DHT) Protocol Node
 * Implements the MIT Chord protocol for scalable P2P lookup and key distribution.
 * Features 160-bit SHA-1 circular identifier space, m-bit Finger Tables,
 * Successor Lists for fault tolerance, and periodic stabilization.
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../utils/logger');

const M_BITS = 160; // Standard Chord 160-bit key space

function hashKey(key) {
  const hash = crypto.createHash('sha1').update(String(key)).digest('hex');
  return BigInt('0x' + hash);
}

function inInterval(val, start, end, inclusiveEnd = false) {
  if (start < end) {
    return inclusiveEnd ? (val > start && val <= end) : (val > start && val < end);
  } else if (start > end) {
    return inclusiveEnd ? (val > start || val <= end) : (val > start || val < end);
  } else {
    // start === end represents entire circle
    return true;
  }
}

class FingerEntry {
  constructor(start, node = null) {
    this.start = start; // BigInt
    this.node = node;   // ChordNode reference or { id: BigInt, address: string }
  }
}

class ChordNode {
  constructor(address, options = {}) {
    this.address = address;
    this.id = hashKey(address);
    this.logger = getLogger(`chord:${this.address}`);

    this.successor = this;
    this.predecessor = null;
    this.successorList = [this];
    this.successorListSize = options.successorListSize || 3;

    // Finger Table: M_BITS entries
    this.fingerTable = [];
    const two = BigInt(2);
    const maxSpace = two ** BigInt(M_BITS);

    for (let i = 0; i < M_BITS; i++) {
      const start = (this.id + (two ** BigInt(i))) % maxSpace;
      this.fingerTable.push(new FingerEntry(start, this));
    }

    // Local Key-Value Store
    this.storage = new Map();

    // Transport RPC Hook
    this.sendRpc = options.sendRpc || null;
  }

  /**
   * Find the successor node responsible for a given identifier ID
   */
  async findSuccessor(id) {
    const targetId = typeof id === 'bigint' ? id : hashKey(id);

    if (inInterval(targetId, this.id, this.successor.id, true)) {
      return this.successor;
    }

    const closestPreceding = this.closestPrecedingNode(targetId);
    if (closestPreceding === this) {
      return this.successor;
    }

    if (closestPreceding.findSuccessor) {
      return await closestPreceding.findSuccessor(targetId);
    } else if (this.sendRpc) {
      const res = await this.sendRpc(closestPreceding.address, 'CHORD_FIND_SUCCESSOR', { id: targetId.toString(16) });
      return res;
    }

    return this.successor;
  }

  closestPrecedingNode(id) {
    for (let i = M_BITS - 1; i >= 0; i--) {
      const fingerNode = this.fingerTable[i].node;
      if (fingerNode && inInterval(fingerNode.id, this.id, id, false)) {
        return fingerNode;
      }
    }
    return this;
  }

  /**
   * Join an existing Chord ring via known bootstrap node
   */
  async join(bootstrapNode) {
    if (!bootstrapNode) {
      // First node in new ring
      this.predecessor = null;
      this.successor = this;
      this.successorList = [this];
    } else {
      this.predecessor = null;
      this.successor = await bootstrapNode.findSuccessor(this.id);
      this.successorList = [this.successor];
      this.fingerTable[0].node = this.successor;
      this.logger.info(`Node ${this.address} joined ring with successor ${this.successor.address}`);
    }
  }

  /**
   * Periodic stabilization routine: verify successor and notify it
   */
  async stabilize() {
    let x = null;
    try {
      x = this.successor.predecessor;
    } catch (e) {}

    if (x && inInterval(x.id, this.id, this.successor.id, false)) {
      this.successor = x;
      this.fingerTable[0].node = x;
    }

    if (this.successor && typeof this.successor.notify === 'function') {
      await this.successor.notify(this);
    }

    // Update successor list
    if (this.successor && this.successor.successorList) {
      this.successorList = [this.successor, ...this.successor.successorList.slice(0, this.successorListSize - 1)];
    }
  }

  /**
   * Successor is notified that this node might be its predecessor
   */
  async notify(node) {
    if (node === this) return;

    if (!this.predecessor || inInterval(node.id, this.predecessor.id, this.id, false)) {
      this.predecessor = node;
      this.logger.debug(`Node ${this.address} updated predecessor to ${node.address}`);
    }
  }

  /**
   * Refresh finger table entries periodically
   */
  async fixFingers() {
    const randomIdx = Math.floor(Math.random() * M_BITS);
    const targetStart = this.fingerTable[randomIdx].start;
    const succ = await this.findSuccessor(targetStart);
    this.fingerTable[randomIdx].node = succ;
  }

  /**
   * Put key-value pair onto the ring
   */
  async put(key, value) {
    const keyHash = hashKey(key);
    const responsibleNode = await this.findSuccessor(keyHash);

    if (responsibleNode === this || responsibleNode.address === this.address) {
      this.storage.set(key, { value, hash: keyHash.toString(16), timestamp: Date.now() });
      return true;
    }

    if (responsibleNode.put) {
      return await responsibleNode.put(key, value);
    } else if (this.sendRpc) {
      return await this.sendRpc(responsibleNode.address, 'CHORD_PUT', { key, value });
    }

    return false;
  }

  /**
   * Get value for key from the responsible node
   */
  async get(key) {
    const keyHash = hashKey(key);
    const responsibleNode = await this.findSuccessor(keyHash);

    if (responsibleNode === this || responsibleNode.address === this.address) {
      const record = this.storage.get(key);
      return record ? record.value : null;
    }

    if (responsibleNode.get) {
      return await responsibleNode.get(key);
    } else if (this.sendRpc) {
      const res = await this.sendRpc(responsibleNode.address, 'CHORD_GET', { key });
      return res ? res.value : null;
    }

    return null;
  }

  getSnapshot() {
    return {
      address: this.address,
      idHex: this.id.toString(16).slice(0, 16) + '...',
      successor: this.successor ? this.successor.address : null,
      predecessor: this.predecessor ? this.predecessor.address : null,
      successorList: this.successorList.map(s => s.address),
      keyCount: this.storage.size,
      keys: Array.from(this.storage.keys())
    };
  }
}

module.exports = {
  hashKey,
  inInterval,
  ChordNode
};
