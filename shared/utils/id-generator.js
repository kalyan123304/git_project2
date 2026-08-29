/**
 * NEXUSDIST High-Performance ID Generator
 * Generates UUIDv4, Snowflake Distributed IDs, Trace IDs, and Span IDs
 */

const crypto = require('crypto');

class IdGenerator {
  constructor(nodeId = 1) {
    this.nodeId = nodeId % 1024; // 10-bit node ID (0-1023)
    this.sequence = 0;           // 12-bit sequence (0-4095)
    this.lastTimestamp = -1;
    this.epoch = 1704067200000;  // 2024-01-01T00:00:00.000Z
  }

  /**
   * Generates standard RFC4122 v4 UUID
   */
  uuid() {
    return crypto.randomUUID();
  }

  /**
   * Generates Snowflake 64-bit distributed ID as string
   */
  snowflake() {
    let timestamp = Date.now();

    if (timestamp < this.lastTimestamp) {
      // Clock moved backwards, wait for next tick
      while (timestamp <= this.lastTimestamp) {
        timestamp = Date.now();
      }
    }

    if (timestamp === this.lastTimestamp) {
      this.sequence = (this.sequence + 1) & 4095;
      if (this.sequence === 0) {
        // Sequence overflow in same millisecond, wait for next millisecond
        while (timestamp <= this.lastTimestamp) {
          timestamp = Date.now();
        }
      }
    } else {
      this.sequence = 0;
    }

    this.lastTimestamp = timestamp;

    const timeDiff = BigInt(timestamp - this.epoch) << 22n;
    const nodeBits = BigInt(this.nodeId) << 12n;
    const seqBits = BigInt(this.sequence);
    const id = timeDiff | nodeBits | seqBits;

    return id.toString();
  }

  /**
   * Generates 32-character hex Trace ID (W3C TraceContext compliant)
   */
  traceId() {
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * Generates 16-character hex Span ID (W3C TraceContext compliant)
   */
  spanId() {
    return crypto.randomBytes(8).toString('hex');
  }

  /**
   * Generates human-readable task/service identifiers (e.g. tsk_a7b9c2, req_84f1a0)
   */
  prefixedId(prefix = 'obj') {
    const randomHex = crypto.randomBytes(6).toString('hex');
    return `${prefix}_${randomHex}`;
  }

  /**
   * Generates secure API Token
   */
  apiToken(length = 32) {
    return crypto.randomBytes(length).toString('base64url');
  }
}

const defaultGenerator = new IdGenerator(1);

module.exports = {
  IdGenerator,
  uuid: () => defaultGenerator.uuid(),
  snowflake: () => defaultGenerator.snowflake(),
  traceId: () => defaultGenerator.traceId(),
  spanId: () => defaultGenerator.spanId(),
  prefixedId: (prefix) => defaultGenerator.prefixedId(prefix),
  apiToken: (length) => defaultGenerator.apiToken(length)
};
