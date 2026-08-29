/**
 * NEXUSDIST - Chang-Roberts Ring Leader Election Algorithm
 * Elects the node with the highest UID around a logical unidirectional token ring.
 * Message complexity: $O(N \log N)$ average, $O(N^2)$ worst case.
 */

'use strict';

const { getLogger } = require('../utils/logger');

class RingElectionNode {
  constructor(nodeId, numericUid, successor = null) {
    this.nodeId = nodeId;
    this.uid = numericUid;
    this.successor = successor; // RingElectionNode or address string
    this.logger = getLogger(`ring-elect:${nodeId}`);

    this.state = 'NON_PARTICIPANT'; // 'NON_PARTICIPANT', 'PARTICIPANT'
    this.leaderUid = null;
    this.leaderId = null;
    this.isLeader = false;

    this.sendRpc = null;
  }

  setSuccessor(successorNode) {
    this.successor = successorNode;
  }

  /**
   * Initiate election by sending own UID to successor
   */
  startElection() {
    this.state = 'PARTICIPANT';
    this.logger.info(`Node ${this.nodeId} (UID: ${this.uid}) started Chang-Roberts Ring Election`);
    this._passElectionMessage(this.uid);
  }

  /**
   * Handle incoming ELECTION(incomingUid) message on the ring
   */
  handleElectionMessage(incomingUid) {
    if (incomingUid > this.uid) {
      // Forward higher UID around ring
      this.state = 'PARTICIPANT';
      this.logger.debug(`Node ${this.nodeId} forwarding higher UID ${incomingUid}`);
      this._passElectionMessage(incomingUid);
    } else if (incomingUid < this.uid) {
      // Swallowed smaller UID! If not already participant, substitute own higher UID
      if (this.state === 'NON_PARTICIPANT') {
        this.state = 'PARTICIPANT';
        this.logger.debug(`Node ${this.nodeId} swallowed UID ${incomingUid} and forwarded own higher UID ${this.uid}`);
        this._passElectionMessage(this.uid);
      } else {
        this.logger.debug(`Node ${this.nodeId} swallowed smaller UID ${incomingUid}`);
      }
    } else {
      // incomingUid === this.uid: Own message traversed the entire ring! Declare victory!
      this.state = 'NON_PARTICIPANT';
      this.isLeader = true;
      this.leaderUid = this.uid;
      this.leaderId = this.nodeId;
      this.logger.info(`👑 Node ${this.nodeId} (UID ${this.uid}) WON RING ELECTION! Broadcasting ELECTED message.`);

      this._passElectedMessage(this.uid, this.nodeId);
    }
  }

  handleElectedMessage(leaderUid, leaderId) {
    if (this.isLeader && leaderId === this.nodeId) {
      // Circulated entire ring back to leader: finished!
      return;
    }

    this.state = 'NON_PARTICIPANT';
    this.leaderUid = leaderUid;
    this.leaderId = leaderId;
    this.isLeader = false;
    this.logger.info(`Node ${this.nodeId} acknowledged elected leader: ${leaderId} (UID ${leaderUid})`);

    this._passElectedMessage(leaderUid, leaderId);
  }

  _passElectionMessage(uid) {
    if (!this.successor) return;
    if (typeof this.successor.handleElectionMessage === 'function') {
      setImmediate(() => this.successor.handleElectionMessage(uid));
    } else if (this.sendRpc) {
      this.sendRpc(this.successor, 'RING_ELECTION', { uid }).catch(() => {});
    }
  }

  _passElectedMessage(leaderUid, leaderId) {
    if (!this.successor) return;
    if (typeof this.successor.handleElectedMessage === 'function') {
      setImmediate(() => this.successor.handleElectedMessage(leaderUid, leaderId));
    } else if (this.sendRpc) {
      this.sendRpc(this.successor, 'RING_ELECTED', { leaderUid, leaderId }).catch(() => {});
    }
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      uid: this.uid,
      state: this.state,
      leaderId: this.leaderId,
      leaderUid: this.leaderUid,
      isLeader: this.isLeader
    };
  }
}

module.exports = RingElectionNode;
