/**
 * NEXUSDIST - Tendermint BFT Consensus Engine
 * Implements Kwon & Buchman (2016) Tendermint Byzantine Fault Tolerant Consensus.
 * State transitions: NewRound -> Propose -> Prevote (+2/3 Polka) -> Precommit (+2/3 Precommit) -> Commit.
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../utils/logger');

class TendermintNode {
  constructor(nodeId, votingPower = 10, validatorSet = []) {
    this.nodeId = nodeId;
    this.votingPower = votingPower;
    this.validatorSet = validatorSet; // Array of { nodeId, votingPower }
    this.logger = getLogger(`bft:tendermint:${nodeId}`);

    this.height = 1;
    this.round = 0;
    this.step = 'NEW_ROUND'; // 'PROPOSE', 'PREVOTE', 'PRECOMMIT', 'COMMIT'

    this.lockedBlock = null;
    this.lockedRound = -1;
    this.validBlock = null;
    this.validRound = -1;

    this.prevotes = new Map();   // round -> Map(voterId -> blockHash)
    this.precommits = new Map(); // round -> Map(voterId -> blockHash)

    this.blockchain = [];
  }

  getTotalVotingPower() {
    return this.validatorSet.reduce((sum, v) => sum + v.votingPower, 0) || this.votingPower;
  }

  getTwoThirdsPower() {
    return Math.floor((this.getTotalVotingPower() * 2) / 3) + 1;
  }

  /**
   * Start new round at current height
   */
  startRound(roundNumber) {
    this.round = roundNumber;
    this.step = 'PROPOSE';
    this.logger.info(`Tendermint Node ${this.nodeId} entered Height ${this.height}, Round ${this.round}`);

    if (!this.prevotes.has(this.round)) this.prevotes.set(this.round, new Map());
    if (!this.precommits.has(this.round)) this.precommits.set(this.round, new Map());
  }

  /**
   * Propose block for this round
   */
  proposeBlock(txs = []) {
    const block = {
      height: this.height,
      round: this.round,
      proposer: this.nodeId,
      txs,
      timestamp: Date.now()
    };
    block.hash = crypto.createHash('sha256').update(JSON.stringify(block)).digest('hex');

    this.logger.info(`Node ${this.nodeId} proposed block ${block.hash.slice(0, 10)} for H=${this.height}, R=${this.round}`);
    return block;
  }

  /**
   * Cast Prevote on proposed block
   */
  castPrevote(block) {
    this.step = 'PREVOTE';
    const voteHash = block ? block.hash : 'nil';
    this.prevotes.get(this.round).set(this.nodeId, { voteHash, power: this.votingPower });

    // Check if +2/3 Polka formed
    return this._checkPolka(block);
  }

  _checkPolka(block) {
    const roundPrevotes = this.prevotes.get(this.round);
    let powerForBlock = 0;

    for (const [voter, vote] of roundPrevotes.entries()) {
      if (block && vote.voteHash === block.hash) {
        powerForBlock += vote.power;
      }
    }

    if (powerForBlock >= this.getTwoThirdsPower()) {
      // +2/3 Polka Reached! Lock block and cast Precommit
      this.lockedBlock = block;
      this.lockedRound = this.round;
      this.validBlock = block;
      this.validRound = this.round;

      this.step = 'PRECOMMIT';
      this.precommits.get(this.round).set(this.nodeId, { voteHash: block.hash, power: this.votingPower });
      this.logger.info(`+2/3 Polka established on ${block.hash.slice(0, 10)}! Locked at Round ${this.round}`);

      return this._checkCommit(block);
    }

    return { polka: false, power: powerForBlock };
  }

  _checkCommit(block) {
    const roundPrecommits = this.precommits.get(this.round);
    let powerForCommit = 0;

    for (const [voter, vote] of roundPrecommits.entries()) {
      if (block && vote.voteHash === block.hash) {
        powerForCommit += vote.power;
      }
    }

    if (powerForCommit >= this.getTwoThirdsPower()) {
      // +2/3 Precommit Reached! Commit block to blockchain!
      this.step = 'COMMIT';
      this.blockchain.push(block);
      this.logger.info(`🎉 Block ${block.hash.slice(0, 10)} COMMITTED at Height ${this.height}`);

      this.height++;
      this.startRound(0);
      return { committed: true, block, height: this.height - 1 };
    }

    return { committed: false, precommitPower: powerForCommit };
  }

  getSnapshot() {
    return {
      nodeId: this.nodeId,
      height: this.height,
      round: this.round,
      step: this.step,
      votingPower: this.votingPower,
      totalClusterPower: this.getTotalVotingPower(),
      twoThirdsQuorum: this.getTwoThirdsPower(),
      committedBlocksCount: this.blockchain.length
    };
  }
}

module.exports = TendermintNode;
