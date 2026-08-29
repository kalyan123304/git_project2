/**
 * NEXUSDIST - Gossip Protocol and Cluster Membership Engine
 * Implements anti-entropy gossip dissemination, Phi Accrual failure detection,
 * and dynamic cluster node state transitions (ALIVE, SUSPECT, DEAD, LEFT).
 */

'use strict';

const EventEmitter = require('events');
const crypto = require('crypto');

const NodeState = {
  ALIVE: 'ALIVE',
  SUSPECT: 'SUSPECT',
  DEAD: 'DEAD',
  LEFT: 'LEFT'
};

class PhiAccrualFailureDetector {
  constructor(options = {}) {
    this.threshold = options.threshold || 8; // Phi threshold
    this.maxSampleSize = options.maxSampleSize || 1000;
    this.minStdDevMs = options.minStdDevMs || 500;
    this.intervals = [];
    this.lastHeartbeat = Date.now();
  }

  heartbeat() {
    const now = Date.now();
    const interval = now - this.lastHeartbeat;
    this.lastHeartbeat = now;

    if (interval > 0) {
      this.intervals.push(interval);
      if (this.intervals.length > this.maxSampleSize) {
        this.intervals.shift();
      }
    }
  }

  phi(now = Date.now()) {
    if (this.intervals.length === 0) return 0;
    const timeSinceLast = now - this.lastHeartbeat;
    const mean = this.intervals.reduce((a, b) => a + b, 0) / this.intervals.length;

    let variance = this.intervals.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / this.intervals.length;
    let stdDev = Math.max(Math.sqrt(variance), this.minStdDevMs);

    // Probability that timeSinceLast is from normal distribution
    const y = (timeSinceLast - mean) / stdDev;
    const e = Math.exp(-y * (1.5976 + 0.070566 * y * y));
    const p = timeSinceLast > mean ? e / (1.0 + e) : 1.0 - 1.0 / (1.0 + e);

    if (p <= 0) return 16;
    return -Math.log10(p);
  }

  isSuspicious(now = Date.now()) {
    return this.phi(now) >= this.threshold;
  }
}

class Member {
  constructor(nodeId, address, port, metadata = {}) {
    this.nodeId = nodeId;
    this.address = address;
    this.port = port;
    this.state = NodeState.ALIVE;
    this.incarnation = 0;
    this.sequence = 0;
    this.metadata = metadata;
    this.lastSeen = Date.now();
    this.detector = new PhiAccrualFailureDetector();
  }

  updateHeartbeat(incarnation, metadata) {
    this.lastSeen = Date.now();
    this.detector.heartbeat();
    if (incarnation > this.incarnation) {
      this.incarnation = incarnation;
      this.state = NodeState.ALIVE;
    }
    if (metadata) {
      this.metadata = Object.assign({}, this.metadata, metadata);
    }
  }

  markSuspect() {
    if (this.state === NodeState.ALIVE) {
      this.state = NodeState.SUSPECT;
    }
  }

  markDead() {
    this.state = NodeState.DEAD;
  }

  markLeft() {
    this.state = NodeState.LEFT;
  }

  isAlive() {
    return this.state === NodeState.ALIVE;
  }

  toJSON() {
    return {
      nodeId: this.nodeId,
      address: this.address,
      port: this.port,
      state: this.state,
      incarnation: this.incarnation,
      metadata: this.metadata,
      lastSeen: this.lastSeen,
      phi: Number(this.detector.phi().toFixed(2))
    };
  }
}

class GossipNode extends EventEmitter {
  constructor(config = {}) {
    super();
    this.nodeId = config.nodeId || `gossip-node-${crypto.randomBytes(4).toString('hex')}`;
    this.address = config.address || '127.0.0.1';
    this.port = config.port || 9000;
    this.gossipIntervalMs = config.gossipIntervalMs || 1000;
    this.fanout = config.fanout || 3;
    this.suspectTimeoutMs = config.suspectTimeoutMs || 5000;
    this.deadTimeoutMs = config.deadTimeoutMs || 15000;
    this.incarnation = 0;

    this.members = new Map();
    this.messageQueue = [];
    this.timer = null;
    this.isRunning = false;

    // Add self to membership
    this.selfMember = new Member(this.nodeId, this.address, this.port, config.metadata || {});
    this.members.set(this.nodeId, this.selfMember);
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.timer = setInterval(() => this._gossipTick(), this.gossipIntervalMs);
    this.emit('started', { nodeId: this.nodeId, address: this.address, port: this.port });
  }

  stop() {
    if (!this.isRunning) return;
    this.isRunning = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.selfMember.markLeft();
    this.emit('stopped', { nodeId: this.nodeId });
  }

  join(peers = []) {
    for (const peer of peers) {
      if (peer.nodeId && peer.nodeId !== this.nodeId) {
        if (!this.members.has(peer.nodeId)) {
          const member = new Member(peer.nodeId, peer.address, peer.port, peer.metadata);
          this.members.set(peer.nodeId, member);
          this.emit('member_joined', member.toJSON());
        }
      }
    }
  }

  broadcast(type, payload) {
    const msg = {
      id: `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      originNodeId: this.nodeId,
      type,
      payload,
      timestamp: Date.now()
    };
    this.messageQueue.push(msg);
    if (this.messageQueue.length > 500) {
      this.messageQueue.shift();
    }
    this.emit('broadcast_queued', msg);
    return msg;
  }

  receiveGossipDigest(digest) {
    if (!digest || !digest.senderId || digest.senderId === this.nodeId) return null;

    const now = Date.now();
    const updates = [];

    // Process members list in digest
    if (Array.isArray(digest.members)) {
      for (const raw of digest.members) {
        if (raw.nodeId === this.nodeId) {
          // If another node claims we are dead or suspect, refute with higher incarnation
          if (raw.state === NodeState.SUSPECT || raw.state === NodeState.DEAD) {
            if (raw.incarnation >= this.incarnation) {
              this.incarnation = raw.incarnation + 1;
              this.selfMember.incarnation = this.incarnation;
              this.selfMember.state = NodeState.ALIVE;
              this.emit('refuted_suspicion', { incarnation: this.incarnation });
            }
          }
          continue;
        }

        let existing = this.members.get(raw.nodeId);
        if (!existing) {
          existing = new Member(raw.nodeId, raw.address, raw.port, raw.metadata);
          this.members.set(raw.nodeId, existing);
          this.emit('member_discovered', existing.toJSON());
        }

        if (raw.incarnation > existing.incarnation) {
          existing.updateHeartbeat(raw.incarnation, raw.metadata);
          existing.state = raw.state;
          updates.push(existing.toJSON());
        } else if (raw.incarnation === existing.incarnation) {
          if (raw.state === NodeState.DEAD && existing.state !== NodeState.DEAD) {
            existing.markDead();
            updates.push(existing.toJSON());
          } else if (raw.state === NodeState.SUSPECT && existing.state === NodeState.ALIVE) {
            existing.markSuspect();
            updates.push(existing.toJSON());
          }
        }
      }
    }

    // Process messages in digest
    if (Array.isArray(digest.messages)) {
      for (const msg of digest.messages) {
        this.emit('message_received', msg);
      }
    }

    return this.createDigest();
  }

  createDigest() {
    this.selfMember.updateHeartbeat(this.incarnation, this.selfMember.metadata);
    return {
      senderId: this.nodeId,
      address: this.address,
      port: this.port,
      timestamp: Date.now(),
      members: Array.from(this.members.values()).map(m => m.toJSON()),
      messages: this.messageQueue.slice(-10)
    };
  }

  _gossipTick() {
    const now = Date.now();

    // 1. Evaluate failure detection on members
    for (const [id, member] of this.members.entries()) {
      if (id === this.nodeId) continue;

      const elapsed = now - member.lastSeen;

      if (member.state === NodeState.ALIVE) {
        if (member.detector.isSuspicious(now) || elapsed > this.suspectTimeoutMs) {
          member.markSuspect();
          this.emit('member_suspect', member.toJSON());
        }
      } else if (member.state === NodeState.SUSPECT) {
        if (elapsed > this.deadTimeoutMs) {
          member.markDead();
          this.emit('member_dead', member.toJSON());
        }
      } else if (member.state === NodeState.DEAD) {
        if (elapsed > this.deadTimeoutMs * 2) {
          this.members.delete(id);
          this.emit('member_evicted', { nodeId: id });
        }
      }
    }

    // 2. Select random peers for gossip round
    const activePeers = Array.from(this.members.values()).filter(m => m.nodeId !== this.nodeId && m.state !== NodeState.DEAD);
    if (activePeers.length === 0) return;

    const shuffled = activePeers.sort(() => 0.5 - Math.random());
    const targets = shuffled.slice(0, this.fanout);
    const digest = this.createDigest();

    for (const target of targets) {
      this.emit('gossip_dispatched', { target: target.nodeId, digest });
    }
  }

  getAliveMembers() {
    return Array.from(this.members.values()).filter(m => m.isAlive()).map(m => m.toJSON());
  }

  getAllMembers() {
    return Array.from(this.members.values()).map(m => m.toJSON());
  }

  getMember(nodeId) {
    const member = this.members.get(nodeId);
    return member ? member.toJSON() : null;
  }
}

module.exports = {
  NodeState,
  PhiAccrualFailureDetector,
  Member,
  GossipNode
};
