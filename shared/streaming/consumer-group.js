/**
 * NEXUSDIST - Streaming Consumer Group Coordinator
 * Manages dynamic consumer group membership, heartbeats, partition assignment
 * strategies (Range & RoundRobin), and committed offset checkpoints.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

const RebalanceStrategy = {
  RANGE: 'RANGE',
  ROUND_ROBIN: 'ROUND_ROBIN'
};

class GroupMember {
  constructor(memberId, clientId, host, topics = []) {
    this.memberId = memberId || prefixedId('member');
    this.clientId = clientId;
    this.host = host || 'localhost';
    this.topics = topics;
    this.lastHeartbeat = Date.now();
    this.assignedPartitions = []; // Array of { topic, partitionId }
  }
}

class ConsumerGroupCoordinator {
  constructor(groupId, options = {}) {
    this.groupId = groupId;
    this.logger = getLogger(`stream:group:${groupId}`);
    this.strategy = options.strategy || RebalanceStrategy.ROUND_ROBIN;
    this.sessionTimeoutMs = options.sessionTimeoutMs || 30000;
    this.rebalanceGeneration = 0;

    this.members = new Map(); // memberId -> GroupMember
    this.leaderMemberId = null;

    // Committed Offsets: Map('topic:partitionId' -> offsetNumber)
    this.committedOffsets = new Map();
  }

  joinGroup(clientId, host, topics = []) {
    const memberId = `${clientId}-${prefixedId('inst')}`;
    const member = new GroupMember(memberId, clientId, host, topics);
    this.members.set(memberId, member);

    if (!this.leaderMemberId || !this.members.has(this.leaderMemberId)) {
      this.leaderMemberId = memberId;
    }

    this.logger.info(`Consumer ${memberId} joined group ${this.groupId}`);
    return member;
  }

  leaveGroup(memberId) {
    if (this.members.has(memberId)) {
      this.members.delete(memberId);
      this.logger.info(`Consumer ${memberId} left group ${this.groupId}`);

      if (this.leaderMemberId === memberId) {
        const remaining = Array.from(this.members.keys());
        this.leaderMemberId = remaining.length > 0 ? remaining[0] : null;
      }
      return true;
    }
    return false;
  }

  heartbeat(memberId) {
    const member = this.members.get(memberId);
    if (member) {
      member.lastHeartbeat = Date.now();
      return true;
    }
    return false;
  }

  /**
   * Rebalance partitions among active group members
   */
  rebalance(topicsWithPartitions) {
    this.rebalanceGeneration++;
    const activeMembers = Array.from(this.members.values());

    if (activeMembers.length === 0) return new Map();

    this.logger.info(`Triggering rebalance (Generation ${this.rebalanceGeneration}) for group ${this.groupId} across ${activeMembers.length} members`);

    // Clear previous assignments
    activeMembers.forEach(m => m.assignedPartitions = []);

    if (this.strategy === RebalanceStrategy.ROUND_ROBIN) {
      // Collect all topic-partitions
      const allPartitions = [];
      for (const [topic, partitionCount] of Object.entries(topicsWithPartitions)) {
        for (let p = 0; p < partitionCount; p++) {
          allPartitions.push({ topic, partitionId: p });
        }
      }

      // Round-robin distribution
      for (let i = 0; i < allPartitions.length; i++) {
        const targetMember = activeMembers[i % activeMembers.length];
        targetMember.assignedPartitions.push(allPartitions[i]);
      }
    } else {
      // Range Assignment Strategy
      for (const [topic, partitionCount] of Object.entries(topicsWithPartitions)) {
        const numMembers = activeMembers.length;
        const numPartitionsPerMember = Math.floor(partitionCount / numMembers);
        const extraPartitions = partitionCount % numMembers;

        let startPartition = 0;
        for (let i = 0; i < numMembers; i++) {
          const numAssigned = numPartitionsPerMember + (i < extraPartitions ? 1 : 0);
          for (let p = startPartition; p < startPartition + numAssigned; p++) {
            activeMembers[i].assignedPartitions.push({ topic, partitionId: p });
          }
          startPartition += numAssigned;
        }
      }
    }

    const assignmentResult = new Map();
    activeMembers.forEach(m => {
      assignmentResult.set(m.memberId, m.assignedPartitions);
    });

    return assignmentResult;
  }

  commitOffset(topic, partitionId, offset) {
    const key = `${topic}:${partitionId}`;
    this.committedOffsets.set(key, offset);
    return offset;
  }

  getCommittedOffset(topic, partitionId) {
    const key = `${topic}:${partitionId}`;
    return this.committedOffsets.get(key) || 0;
  }

  getSnapshot() {
    return {
      groupId: this.groupId,
      strategy: this.strategy,
      generation: this.rebalanceGeneration,
      leaderId: this.leaderMemberId,
      memberCount: this.members.size,
      members: Array.from(this.members.values()).map(m => ({
        memberId: m.memberId,
        clientId: m.clientId,
        assignedPartitions: m.assignedPartitions,
        lastHeartbeat: m.lastHeartbeat
      })),
      committedOffsets: Object.fromEntries(this.committedOffsets)
    };
  }
}

module.exports = {
  RebalanceStrategy,
  GroupMember,
  ConsumerGroupCoordinator
};
