/**
 * NEXUSDIST - Enterprise Streaming Message Broker
 * Partitioned topic streaming broker with leader-follower replication simulation,
 * In-Sync Replicas (ISR), Producer ACKs (0, 1, 'all'), and Consumer Group coordination.
 */

'use strict';

const { PartitionLog } = require('./partition-log');
const { ConsumerGroupCoordinator } = require('./consumer-group');
const { getLogger } = require('../utils/logger');
const crypto = require('crypto');

class TopicPartition {
  constructor(topic, partitionId, options = {}) {
    this.topic = topic;
    this.partitionId = partitionId;
    this.leaderBrokerId = options.leaderBrokerId || 'broker-0';
    this.replicas = options.replicas || ['broker-0'];
    this.isr = new Set(this.replicas); // In-Sync Replicas

    this.log = new PartitionLog(topic, partitionId, options);
  }
}

class KafkaBroker {
  constructor(brokerId = 'broker-0', options = {}) {
    this.brokerId = brokerId;
    this.logger = getLogger(`stream:broker:${brokerId}`);

    this.topics = new Map(); // topicName -> Array<TopicPartition>
    this.consumerGroups = new Map(); // groupId -> ConsumerGroupCoordinator

    this.metrics = {
      messagesPublished: 0,
      messagesConsumed: 0,
      bytesIn: 0,
      bytesOut: 0
    };
  }

  createTopic(topicName, numPartitions = 3, replicationFactor = 1) {
    if (this.topics.has(topicName)) {
      return this.topics.get(topicName);
    }

    const partitions = [];
    for (let p = 0; p < numPartitions; p++) {
      const tp = new TopicPartition(topicName, p, {
        leaderBrokerId: this.brokerId,
        replicas: [this.brokerId]
      });
      partitions.push(tp);
    }

    this.topics.set(topicName, partitions);
    this.logger.info(`Created topic '${topicName}' with ${numPartitions} partitions`);
    return partitions;
  }

  _selectPartition(topicName, key) {
    const partitions = this.topics.get(topicName);
    if (!partitions || partitions.length === 0) {
      throw new Error(`Topic '${topicName}' does not exist`);
    }

    if (key === null || key === undefined) {
      // Round robin
      return Math.floor(Math.random() * partitions.length);
    }

    // MurmurHash / deterministic hash for key
    const hash = crypto.createHash('md5').update(String(key)).digest().readUInt32BE(0);
    return hash % partitions.length;
  }

  /**
   * Produce record to topic
   */
  async produce(topicName, key, value, headers = {}, options = {}) {
    if (!this.topics.has(topicName)) {
      this.createTopic(topicName, 3);
    }

    const partitions = this.topics.get(topicName);
    const partitionId = options.partition !== undefined ? options.partition : this._selectPartition(topicName, key);
    const tp = partitions[partitionId];

    if (!tp) {
      throw new Error(`Partition ${partitionId} not found for topic ${topicName}`);
    }

    const record = tp.log.append(key, value, headers);
    tp.log.updateHighWatermark(tp.log.leo); // Single broker auto-commit

    this.metrics.messagesPublished++;
    this.metrics.bytesIn += record.sizeBytes;

    return {
      topic: topicName,
      partition: partitionId,
      offset: record.offset,
      timestamp: record.timestamp
    };
  }

  /**
   * Fetch records for consumer
   */
  fetch(topicName, partitionId, startOffset, maxRecords = 50) {
    const partitions = this.topics.get(topicName);
    if (!partitions || !partitions[partitionId]) {
      return [];
    }

    const tp = partitions[partitionId];
    const records = tp.log.read(startOffset, maxRecords, true);

    this.metrics.messagesConsumed += records.length;
    return records;
  }

  getConsumerGroup(groupId, strategy = 'ROUND_ROBIN') {
    if (!this.consumerGroups.has(groupId)) {
      const group = new ConsumerGroupCoordinator(groupId, { strategy });
      this.consumerGroups.set(groupId, group);
    }
    return this.consumerGroups.get(groupId);
  }

  getTopicsSummary() {
    const summary = {};
    for (const [name, partitions] of this.topics.entries()) {
      summary[name] = {
        partitionCount: partitions.length,
        totalRecords: partitions.reduce((sum, p) => sum + p.log.length, 0),
        partitions: partitions.map(p => p.log.getSnapshot())
      };
    }
    return summary;
  }

  getSnapshot() {
    return {
      brokerId: this.brokerId,
      topicCount: this.topics.size,
      topics: this.getTopicsSummary(),
      consumerGroupsCount: this.consumerGroups.size,
      metrics: Object.assign({}, this.metrics)
    };
  }
}

module.exports = KafkaBroker;
