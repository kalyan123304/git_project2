/**
 * NEXUSDIST - Google Chubby Distributed Lock Service
 * Provides coarse-grained advisory distributed locks, session keep-alives,
 * Sequencers (fencing tokens) to prevent split-brain write corruption,
 * and event notifications (File modified, Lock acquired/lost).
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');
const logger = getLogger('chubby:lock');

class ChubbyLockNode {
  constructor(path) {
    this.path = path;
    this.holderSessionId = null;
    this.sequencer = 0; // Monotonic fencing token
    this.acquiredAt = null;
    this.waiters = []; // Array of { sessionId, resolve, reject }
  }
}

class ChubbyLockService {
  constructor() {
    this.locks = new Map(); // path -> ChubbyLockNode
    this.sessions = new Map(); // sessionId -> { clientId, lastKeepAlive, isAlive }
    this.globalSequencer = 1000;
  }

  createSession(clientId) {
    const sessionId = prefixedId('sess_chubby');
    this.sessions.set(sessionId, {
      sessionId,
      clientId,
      lastKeepAlive: Date.now(),
      isAlive: true
    });
    logger.info(`Established Chubby Client Session ${sessionId} for ${clientId}`);
    return sessionId;
  }

  keepAlive(sessionId) {
    const sess = this.sessions.get(sessionId);
    if (!sess) return false;
    sess.lastKeepAlive = Date.now();
    return true;
  }

  /**
   * Acquire Advisory Distributed Lock
   */
  async acquireLock(path, sessionId) {
    if (!this.sessions.has(sessionId)) {
      throw new Error(`Invalid session ID ${sessionId}`);
    }

    let lockNode = this.locks.get(path);
    if (!lockNode) {
      lockNode = new ChubbyLockNode(path);
      this.locks.set(path, lockNode);
    }

    if (lockNode.holderSessionId === null) {
      this.globalSequencer++;
      lockNode.holderSessionId = sessionId;
      lockNode.sequencer = this.globalSequencer;
      lockNode.acquiredAt = Date.now();

      logger.info(`Chubby Lock ACQUIRED on '${path}' by session ${sessionId} (Sequencer: ${lockNode.sequencer})`);
      return {
        path,
        acquired: true,
        sequencer: lockNode.sequencer,
        holderSessionId: sessionId
      };
    }

    if (lockNode.holderSessionId === sessionId) {
      return { path, acquired: true, sequencer: lockNode.sequencer, holderSessionId: sessionId };
    }

    // Lock is currently held by someone else: Wait
    return new Promise((resolve, reject) => {
      lockNode.waiters.push({ sessionId, resolve, reject });
    });
  }

  /**
   * Release Lock and grant to next waiter
   */
  releaseLock(path, sessionId) {
    const lockNode = this.locks.get(path);
    if (!lockNode || lockNode.holderSessionId !== sessionId) {
      return false;
    }

    logger.info(`Chubby Lock RELEASED on '${path}' by session ${sessionId}`);

    if (lockNode.waiters.length > 0) {
      const next = lockNode.waiters.shift();
      this.globalSequencer++;
      lockNode.holderSessionId = next.sessionId;
      lockNode.sequencer = this.globalSequencer;
      lockNode.acquiredAt = Date.now();

      next.resolve({
        path,
        acquired: true,
        sequencer: lockNode.sequencer,
        holderSessionId: next.sessionId
      });
    } else {
      lockNode.holderSessionId = null;
      lockNode.acquiredAt = null;
    }

    return true;
  }

  /**
   * Validate Fencing Sequencer token at resource write boundary
   */
  validateSequencer(path, testSequencer) {
    const lockNode = this.locks.get(path);
    if (!lockNode) return false;
    return lockNode.sequencer === testSequencer;
  }
}

module.exports = {
  ChubbyLockNode,
  ChubbyLockService
};
