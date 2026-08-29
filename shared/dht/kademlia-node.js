/**
 * NEXUSDIST - Kademlia Distributed Hash Table (DHT) Protocol Node
 * Implements the Kademlia P2P routing algorithm with 160-bit XOR distance metric,
 * k-buckets (default k=20, alpha=3 concurrency), PING, STORE, FIND_NODE, and FIND_VALUE RPCs.
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../utils/logger');

const BITS = 160;
const K_PARAM = 20;   // Bucket capacity
const ALPHA = 3;      // Parallel lookup concurrency parameter

function sha1BigInt(input) {
  const hex = crypto.createHash('sha1').update(String(input)).digest('hex');
  return BigInt('0x' + hex);
}

function xorDistance(id1, id2) {
  return id1 ^ id2;
}

class Contact {
  constructor(nodeId, address, port) {
    this.nodeId = typeof nodeId === 'bigint' ? nodeId : sha1BigInt(nodeId);
    this.address = address;
    this.port = port || 8000;
    this.lastSeen = Date.now();
  }

  get idHex() {
    return this.nodeId.toString(16).padStart(40, '0');
  }
}

class KBucket {
  constructor(capacity = K_PARAM) {
    this.capacity = capacity;
    this.contacts = []; // Ordered by least-recently seen to most-recently seen
  }

  add(contact) {
    const existingIdx = this.contacts.findIndex(c => c.nodeId === contact.nodeId);
    if (existingIdx !== -1) {
      // Move to tail (most recently seen)
      this.contacts.splice(existingIdx, 1);
      contact.lastSeen = Date.now();
      this.contacts.push(contact);
      return true;
    }

    if (this.contacts.length < this.capacity) {
      contact.lastSeen = Date.now();
      this.contacts.push(contact);
      return true;
    }

    return false; // Bucket is full (triggers ping of oldest contact)
  }

  get length() {
    return this.contacts.length;
  }
}

class KademliaNode {
  constructor(nodeId, address, port = 8000, options = {}) {
    this.nodeId = typeof nodeId === 'bigint' ? nodeId : sha1BigInt(nodeId || address);
    this.address = address;
    this.port = port;
    this.logger = getLogger(`kademlia:${this.idHex.slice(0, 8)}`);

    // 160 K-Buckets
    this.buckets = [];
    for (let i = 0; i < BITS; i++) {
      this.buckets.push(new KBucket(options.k || K_PARAM));
    }

    // Local Key-Value Store
    this.storage = new Map();

    // Transport RPC
    this.sendRpc = options.sendRpc || null;
  }

  get idHex() {
    return this.nodeId.toString(16).padStart(40, '0');
  }

  _getBucketIndex(targetId) {
    const dist = xorDistance(this.nodeId, targetId);
    if (dist === 0n) return 0;
    const binStr = dist.toString(2);
    return Math.min(BITS - 1, binStr.length - 1);
  }

  updateRoutingTable(contact) {
    if (contact.nodeId === this.nodeId) return;
    const bucketIdx = this._getBucketIndex(contact.nodeId);
    this.buckets[bucketIdx].add(contact);
  }

  /**
   * Find closest k contacts to a target ID
   */
  findClosestNodes(targetId, count = K_PARAM) {
    const allContacts = [];
    for (const bucket of this.buckets) {
      for (const c of bucket.contacts) {
        allContacts.push(c);
      }
    }

    allContacts.sort((a, b) => {
      const distA = xorDistance(a.nodeId, targetId);
      const distB = xorDistance(b.nodeId, targetId);
      return distA < distB ? -1 : distA > distB ? 1 : 0;
    });

    return allContacts.slice(0, count);
  }

  /**
   * RPC 1: PING
   */
  handlePingRPC(senderContact) {
    this.updateRoutingTable(senderContact);
    return { status: 'PONG', nodeId: this.idHex };
  }

  /**
   * RPC 2: STORE
   */
  handleStoreRPC(senderContact, key, value) {
    this.updateRoutingTable(senderContact);
    const keyId = sha1BigInt(key);
    this.storage.set(key, { value, keyId, storedAt: Date.now() });
    this.logger.debug(`Stored key '${key}' from ${senderContact.address}`);
    return { success: true };
  }

  /**
   * RPC 3: FIND_NODE
   */
  handleFindNodeRPC(senderContact, targetIdHex) {
    this.updateRoutingTable(senderContact);
    const targetId = BigInt('0x' + targetIdHex);
    const closest = this.findClosestNodes(targetId, K_PARAM);
    return { nodes: closest.map(c => ({ nodeId: c.idHex, address: c.address, port: c.port })) };
  }

  /**
   * RPC 4: FIND_VALUE
   */
  handleFindValueRPC(senderContact, key) {
    this.updateRoutingTable(senderContact);
    if (this.storage.has(key)) {
      return { value: this.storage.get(key).value };
    }
    const keyId = sha1BigInt(key);
    const closest = this.findClosestNodes(keyId, K_PARAM);
    return { nodes: closest.map(c => ({ nodeId: c.idHex, address: c.address, port: c.port })) };
  }

  /**
   * Iterative lookup for a key across the Kademlia DHT
   */
  async get(key) {
    const keyId = sha1BigInt(key);

    // Check local storage first
    if (this.storage.has(key)) {
      return this.storage.get(key).value;
    }

    const queried = new Set([this.idHex]);
    let candidates = this.findClosestNodes(keyId, ALPHA);

    while (candidates.length > 0) {
      const nextBatch = candidates.filter(c => !queried.has(c.idHex)).slice(0, ALPHA);
      if (nextBatch.length === 0) break;

      const promises = nextBatch.map(async (contact) => {
        queried.add(contact.idHex);
        try {
          if (contact.handleFindValueRPC) {
            return await contact.handleFindValueRPC(new Contact(this.nodeId, this.address, this.port), key);
          } else if (this.sendRpc) {
            return await this.sendRpc(contact.address, 'KAD_FIND_VALUE', { key });
          }
        } catch (e) {
          return null;
        }
      });

      const responses = await Promise.all(promises);

      for (const res of responses) {
        if (!res) continue;
        if (res.value !== undefined) {
          return res.value; // Found value!
        }
        if (res.nodes) {
          for (const n of res.nodes) {
            const newContact = new Contact(n.nodeId, n.address, n.port);
            this.updateRoutingTable(newContact);
            if (!queried.has(newContact.idHex)) {
              candidates.push(newContact);
            }
          }
        }
      }

      candidates.sort((a, b) => {
        const dA = xorDistance(a.nodeId, keyId);
        const dB = xorDistance(b.nodeId, keyId);
        return dA < dB ? -1 : dA > dB ? 1 : 0;
      });
    }

    return null;
  }

  /**
   * Store a key-value pair onto the k closest nodes to the key
   */
  async put(key, value) {
    const keyId = sha1BigInt(key);
    const closestNodes = this.findClosestNodes(keyId, K_PARAM);

    // Store locally if we are among the closest
    this.storage.set(key, { value, keyId, storedAt: Date.now() });

    const selfContact = new Contact(this.nodeId, this.address, this.port);
    const storePromises = closestNodes.map(async (node) => {
      try {
        if (node.handleStoreRPC) {
          await node.handleStoreRPC(selfContact, key, value);
        } else if (this.sendRpc) {
          await this.sendRpc(node.address, 'KAD_STORE', { key, value });
        }
      } catch (e) {}
    });

    await Promise.all(storePromises);
    return true;
  }

  getSnapshot() {
    let totalContacts = 0;
    this.buckets.forEach(b => totalContacts += b.length);

    return {
      nodeId: this.idHex,
      address: this.address,
      port: this.port,
      totalContacts,
      storedKeysCount: this.storage.size,
      storedKeys: Array.from(this.storage.keys())
    };
  }
}

module.exports = {
  sha1BigInt,
  xorDistance,
  Contact,
  KBucket,
  KademliaNode
};
