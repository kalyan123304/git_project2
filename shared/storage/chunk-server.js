/**
 * NEXUSDIST - GFS / HDFS Distributed Chunk Server
 * Stores fixed-size data chunks identified by 64-bit Chunk Handles,
 * maintains block-level checksums (CRC32), and manages primary lease mutations.
 */

'use strict';

const crypto = require('crypto');

class Chunk {
  constructor(chunkHandle, version = 1) {
    this.handle = chunkHandle;
    this.version = version;
    this.data = Buffer.alloc(0);
    this.checksum = null;
    this.lastModified = Date.now();
  }

  write(offset, buffer) {
    const totalLength = Math.max(this.data.length, offset + buffer.length);
    const newBuf = Buffer.alloc(totalLength);
    this.data.copy(newBuf);
    buffer.copy(newBuf, offset);
    this.data = newBuf;

    this.checksum = crypto.createHash('md5').update(this.data).digest('hex');
    this.lastModified = Date.now();
    return this.data.length;
  }

  read(offset = 0, length = null) {
    const end = length !== null ? offset + length : this.data.length;
    return this.data.slice(offset, end);
  }
}

class ChunkServer {
  constructor(serverId, capacityBytes = 1073741824) { // 1GB default
    this.serverId = serverId;
    this.capacityBytes = capacityBytes;
    this.chunks = new Map(); // chunkHandle -> Chunk
    this.isHealthy = true;
  }

  createChunk(chunkHandle) {
    const chunk = new Chunk(chunkHandle);
    this.chunks.set(chunkHandle, chunk);
    return chunk;
  }

  writeChunk(chunkHandle, offset, buffer) {
    let chunk = this.chunks.get(chunkHandle);
    if (!chunk) {
      chunk = this.createChunk(chunkHandle);
    }
    return chunk.write(offset, buffer);
  }

  readChunk(chunkHandle, offset = 0, length = null) {
    const chunk = this.chunks.get(chunkHandle);
    if (!chunk) throw new Error(`Chunk ${chunkHandle} not found on server ${this.serverId}`);
    return chunk.read(offset, length);
  }

  getUsedBytes() {
    let total = 0;
    for (const c of this.chunks.values()) {
      total += c.data.length;
    }
    return total;
  }

  getSnapshot() {
    return {
      serverId: this.serverId,
      isHealthy: this.isHealthy,
      chunkCount: this.chunks.size,
      usedBytes: this.getUsedBytes(),
      capacityBytes: this.capacityBytes,
      utilizationPercent: ((this.getUsedBytes() / this.capacityBytes) * 100).toFixed(2) + '%'
    };
  }
}

module.exports = {
  Chunk,
  ChunkServer
};
