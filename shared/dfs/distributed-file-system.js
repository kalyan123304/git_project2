/**
 * NEXUSDIST - Enterprise Distributed File System (DFS) Coordinator
 * Unifies POSIX INode Tables, Hierarchical Directory Trees, Block Chunk Servers,
 * and Byte-Range Lock Managers into a unified distributed file system interface.
 */

'use strict';

const { INodeTable } = require('./inode-table');
const { DirectoryTree } = require('./directory-tree');
const { LeaseLockManager } = require('./lease-lock-manager');
const { GFSChunkServer } = require('../storage/chunk-server');
const { getLogger } = require('../utils/logger');
const logger = getLogger('dfs:coordinator');

class DistributedFileSystem {
  constructor() {
    this.inodeTable = new INodeTable();
    this.directoryTree = new DirectoryTree(this.inodeTable);
    this.lockManager = new LeaseLockManager();
    this.chunkServers = [
      new GFSChunkServer('chunkserver-01'),
      new GFSChunkServer('chunkserver-02'),
      new GFSChunkServer('chunkserver-03')
    ];
  }

  /**
   * Write file to DFS with automatic chunking and block allocation
   */
  async writeFile(path, contentBuffer, clientId) {
    logger.info(`DFS: Writing file '${path}' (${contentBuffer.length} bytes) for client '${clientId}'`);

    // 1. Create or resolve file in directory tree
    const entry = this.directoryTree.createFile(path);
    const inode = this.inodeTable.getINode(entry.inode);

    // 2. Allocate chunks and distribute across chunk servers
    const chunkSize = 64 * 1024; // 64 KB chunk size
    const totalChunks = Math.ceil(contentBuffer.length / chunkSize) || 1;

    for (let i = 0; i < totalChunks; i++) {
      const chunkData = contentBuffer.slice(i * chunkSize, (i + 1) * chunkSize);
      const targetServer = this.chunkServers[i % this.chunkServers.length];

      const blockInfo = targetServer.writeChunk(`blk_${inode.id}_${i}`, chunkData);
      inode.addBlock(blockInfo.chunkHandle);
    }

    inode.size = contentBuffer.length;
    inode.mtime = new Date().toISOString();

    return {
      path,
      inode: inode.id,
      sizeBytes: inode.size,
      chunksCount: totalChunks
    };
  }

  /**
   * Read file from DFS across distributed chunk servers
   */
  async readFile(path, clientId) {
    const entry = this.directoryTree.resolvePath(path);
    if (!entry) throw new Error(`File '${path}' not found in DFS`);

    const inode = this.inodeTable.getINode(entry.inode);
    const chunkBuffers = [];

    for (let i = 0; i < inode.directBlocks.length; i++) {
      const chunkHandle = inode.directBlocks[i];
      const server = this.chunkServers[i % this.chunkServers.length];
      const data = server.readChunk(chunkHandle);
      if (data) chunkBuffers.push(data);
    }

    return {
      path,
      size: inode.size,
      content: Buffer.concat(chunkBuffers)
    };
  }

  getSnapshot() {
    return {
      totalINodes: this.inodeTable.inodes.size,
      totalDirectoryEntries: this.directoryTree.root.children.size,
      activeChunkServers: this.chunkServers.length
    };
  }
}

module.exports = DistributedFileSystem;
