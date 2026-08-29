/**
 * NEXUSDIST - Distributed Hash Table (DHT) & P2P Protocols Exports
 */

'use strict';

const { hashKey, inInterval, ChordNode } = require('./chord-node');
const { sha1BigInt, xorDistance, Contact, KBucket, KademliaNode } = require('./kademlia-node');

module.exports = {
  // Chord Protocol
  hashKey,
  inInterval,
  ChordNode,

  // Kademlia Protocol
  sha1BigInt,
  xorDistance,
  Contact,
  KBucket,
  KademliaNode
};
