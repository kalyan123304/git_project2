/**
 * NEXUSDIST - Open Group XA Distributed Transaction Coordinator
 * Implements the standard XA interface (xa_start, xa_end, xa_prepare, xa_commit, xa_rollback)
 * across heterogeneous database and message broker Resource Managers (RMs).
 */

'use strict';

const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');
const logger = getLogger('tx:xa-coordinator');

const XAStatus = {
  ACTIVE: 'ACTIVE',
  IDLE: 'IDLE',
  PREPARED: 'PREPARED',
  COMMITTED: 'COMMITTED',
  ROLLEDBACK: 'ROLLEDBACK',
  HEURISTIC_HAZARD: 'HEURISTIC_HAZARD'
};

const XAReturnCode = {
  XA_OK: 0,
  XAER_RMERR: -3,
  XAER_NOTA: -4,
  XAER_INVAL: -5,
  XA_RDONLY: 3,
  XA_HEURHAZ: 8
};

class XID {
  constructor(formatId = 1, gtrid = null, bqual = null) {
    this.formatId = formatId;
    this.gtrid = gtrid || prefixedId('gtrid'); // Global Transaction ID
    this.bqual = bqual || prefixedId('bqual'); // Branch Qualifier
  }

  toString() {
    return `${this.formatId}:${this.gtrid}:${this.bqual}`;
  }
}

class XAResourceManager {
  constructor(rmId, name) {
    this.rmId = rmId;
    this.name = name;
    this.branches = new Map(); // xidString -> { state, data }
  }

  async xaStart(xid, flags = 0) {
    const xidStr = xid.toString();
    this.branches.set(xidStr, { xid, state: XAStatus.ACTIVE, data: {} });
    return XAReturnCode.XA_OK;
  }

  async xaEnd(xid, flags = 0) {
    const xidStr = xid.toString();
    const branch = this.branches.get(xidStr);
    if (!branch) return XAReturnCode.XAER_NOTA;
    branch.state = XAStatus.IDLE;
    return XAReturnCode.XA_OK;
  }

  async xaPrepare(xid) {
    const xidStr = xid.toString();
    const branch = this.branches.get(xidStr);
    if (!branch) return XAReturnCode.XAER_NOTA;
    branch.state = XAStatus.PREPARED;
    return XAReturnCode.XA_OK;
  }

  async xaCommit(xid, onePhase = false) {
    const xidStr = xid.toString();
    const branch = this.branches.get(xidStr);
    if (!branch) return XAReturnCode.XAER_NOTA;
    branch.state = XAStatus.COMMITTED;
    return XAReturnCode.XA_OK;
  }

  async xaRollback(xid) {
    const xidStr = xid.toString();
    const branch = this.branches.get(xidStr);
    if (!branch) return XAReturnCode.XAER_NOTA;
    branch.state = XAStatus.ROLLEDBACK;
    return XAReturnCode.XA_OK;
  }
}

class XATransactionCoordinator {
  constructor(coordinatorId = 'xa-tm-0') {
    this.coordinatorId = coordinatorId;
    this.resourceManagers = new Map(); // rmId -> XAResourceManager
    this.transactions = new Map();     // gtrid -> { xid, state, participants: [] }
  }

  registerResourceManager(rm) {
    this.resourceManagers.set(rm.rmId, rm);
    logger.info(`Registered XA Resource Manager: ${rm.name} (${rm.rmId})`);
  }

  async beginTransaction() {
    const xid = new XID();
    const tx = {
      xid,
      gtrid: xid.gtrid,
      state: XAStatus.ACTIVE,
      participants: [],
      startedAt: Date.now()
    };

    this.transactions.set(xid.gtrid, tx);
    logger.info(`Started global XA transaction ${xid.gtrid}`);
    return tx;
  }

  async enlistResource(gtrid, rmId) {
    const tx = this.transactions.get(gtrid);
    const rm = this.resourceManagers.get(rmId);
    if (!tx || !rm) throw new Error('Transaction or RM not found');

    const branchXid = new XID(tx.xid.formatId, tx.gtrid, prefixedId(`b_${rmId}`));
    await rm.xaStart(branchXid);
    tx.participants.push({ rmId, rm, branchXid });

    return branchXid;
  }

  async commit(gtrid) {
    const tx = this.transactions.get(gtrid);
    if (!tx) throw new Error('Transaction not found');

    logger.info(`Beginning Phase 1 (xa_prepare) for XA transaction ${gtrid}`);

    // End all branches
    for (const p of tx.participants) {
      await p.rm.xaEnd(p.branchXid);
    }

    // Phase 1: Prepare
    let allPrepared = true;
    for (const p of tx.participants) {
      const code = await p.rm.xaPrepare(p.branchXid);
      if (code !== XAReturnCode.XA_OK && code !== XAReturnCode.XA_RDONLY) {
        allPrepared = false;
        break;
      }
    }

    // Phase 2: Commit or Rollback
    if (allPrepared) {
      logger.info(`All RMs prepared successfully for ${gtrid}. Issuing global xa_commit.`);
      for (const p of tx.participants) {
        await p.rm.xaCommit(p.branchXid);
      }
      tx.state = XAStatus.COMMITTED;
      return { success: true, gtrid, state: XAStatus.COMMITTED };
    } else {
      logger.warn(`Prepare failed for ${gtrid}. Rolling back all branches.`);
      for (const p of tx.participants) {
        await p.rm.xaRollback(p.branchXid);
      }
      tx.state = XAStatus.ROLLEDBACK;
      return { success: false, gtrid, state: XAStatus.ROLLEDBACK };
    }
  }
}

module.exports = {
  XAStatus,
  XAReturnCode,
  XID,
  XAResourceManager,
  XATransactionCoordinator
};
