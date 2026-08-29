/**
 * Unit Tests - Gossip Protocol & Phi Accrual Failure Detector
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { GossipNode, PhiAccrualFailureDetector, NodeState } = require('../../shared/gossip');

describe('Gossip Protocol & Failure Detection Tests', () => {
  it('Phi Accrual detector should calculate low phi for regular heartbeats', () => {
    const detector = new PhiAccrualFailureDetector({ threshold: 8 });
    for (let i = 0; i < 20; i++) {
      detector.heartbeat();
    }
    expect(detector.phi()).toBeLessThan(8);
    expect(detector.isSuspicious()).toBe(false);
  });

  it('GossipNode should discover peers and exchange membership digests', () => {
    const nodeA = new GossipNode({ nodeId: 'node-A', port: 9001 });
    const nodeB = new GossipNode({ nodeId: 'node-B', port: 9002 });

    nodeA.join([{ nodeId: 'node-B', address: '127.0.0.1', port: 9002 }]);

    expect(nodeA.getAllMembers().length).toBe(2);
    expect(nodeA.getMember('node-B').state).toBe(NodeState.ALIVE);

    const digest = nodeA.createDigest();
    expect(digest.senderId).toBe('node-A');
    expect(digest.members.length).toBe(2);

    nodeB.receiveGossipDigest(digest);
    expect(nodeB.getAllMembers().length).toBe(2);
  });

  it('should refute suspicion with incremented incarnation number', () => {
    const nodeA = new GossipNode({ nodeId: 'node-A', port: 9001 });
    const fakeSuspectDigest = {
      senderId: 'node-C',
      members: [{ nodeId: 'node-A', incarnation: 0, state: NodeState.SUSPECT }]
    };

    nodeA.receiveGossipDigest(fakeSuspectDigest);
    expect(nodeA.incarnation).toBeGreaterThan(0);
    expect(nodeA.selfMember.state).toBe(NodeState.ALIVE);
  });
});
