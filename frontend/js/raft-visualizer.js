/**
 * NEXUSDIST - Raft Consensus Cluster Visualizer Frontend Controller
 * Animates live Heartbeat AppendEntries RPCs, leader election timeouts,
 * log entry replication quorums, and node crash recoveries.
 */

'use strict';

class RaftVisualizerApp {
  constructor() {
    this.streamLog = document.getElementById('rpc-stream-log');
    this.btnPropose = document.getElementById('btn-propose-entry');
    this.btnElect = document.getElementById('btn-trigger-election');

    this.nodes = [
      { id: 1, role: 'LEADER', term: 3, commit: 12, logs: 12, alive: true },
      { id: 2, role: 'FOLLOWER', term: 3, commit: 12, logs: 12, alive: true },
      { id: 3, role: 'FOLLOWER', term: 3, commit: 12, logs: 12, alive: true },
      { id: 4, role: 'FOLLOWER', term: 3, commit: 12, logs: 12, alive: true },
      { id: 5, role: 'FOLLOWER', term: 3, commit: 12, logs: 12, alive: true }
    ];

    this._initEventListeners();
    this._startHeartbeatSimulation();
  }

  _initEventListeners() {
    this.btnPropose?.addEventListener('click', () => this.proposeEntry());
    this.btnElect?.addEventListener('click', () => this.forceElection());

    document.querySelectorAll('.btn-kill').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const nodeId = parseInt(e.target.getAttribute('data-node'), 10);
        this.toggleNode(nodeId, e.target);
      });
    });
  }

  proposeEntry() {
    const leader = this.nodes.find(n => n.role === 'LEADER' && n.alive);
    if (!leader) {
      if (window.Utils) window.Utils.showToast('No active Leader in cluster!', 'danger');
      return;
    }

    leader.logs++;
    this.logRPC(`[LEADER Node ${leader.id}] Client proposed command -> Log index #${leader.logs}`);

    // Replicate to followers
    let acks = 1;
    this.nodes.forEach(follower => {
      if (follower.id !== leader.id && follower.alive) {
        follower.logs = leader.logs;
        acks++;
        this.logRPC(`[AppendEntries] Node ${leader.id} -> Node ${follower.id} (index=${leader.logs}, term=${leader.term}) -> ACK`);
      }
    });

    if (acks >= 3) {
      // Majority reached
      this.nodes.forEach(n => {
        if (n.alive) n.commit = leader.logs;
      });
      this.logRPC(`[COMMIT] Log index #${leader.logs} committed by quorum (${acks}/5 nodes)`);
      if (window.Utils) window.Utils.showToast(`Log #${leader.logs} committed across ${acks} nodes`, 'success');
    }

    this.updateUI();
  }

  forceElection() {
    const candidate = this.nodes.find(n => n.role === 'FOLLOWER' && n.alive);
    if (!candidate) return;

    // Demote current leader
    this.nodes.forEach(n => {
      if (n.role === 'LEADER') n.role = 'FOLLOWER';
    });

    candidate.role = 'CANDIDATE';
    candidate.term++;
    this.logRPC(`[ELECTION] Node ${candidate.id} election timeout! Increment term to ${candidate.term}`);
    this.logRPC(`[RequestVote] Node ${candidate.id} broadcasted RequestVote(term=${candidate.term})`);

    let votes = 1;
    this.nodes.forEach(n => {
      if (n.id !== candidate.id && n.alive) {
        votes++;
        this.logRPC(`[VoteGranted] Node ${n.id} -> Node ${candidate.id}`);
      }
    });

    if (votes >= 3) {
      candidate.role = 'LEADER';
      this.logRPC(`👑 [NEW LEADER] Node ${candidate.id} elected Leader for term ${candidate.term} with ${votes} votes!`);
      if (window.Utils) window.Utils.showToast(`Node ${candidate.id} elected Leader for term ${candidate.term}!`, 'success');
    }

    this.updateUI();
  }

  toggleNode(nodeId, btn) {
    const node = this.nodes.find(n => n.id === nodeId);
    if (!node) return;

    node.alive = !node.alive;
    if (!node.alive) {
      btn.textContent = 'Restart Node';
      btn.className = 'btn btn-sm btn-danger btn-block btn-kill';
      if (node.role === 'LEADER') {
        node.role = 'OFFLINE';
        this.logRPC(`💀 [CRASH] Leader Node ${nodeId} killed!`);
        setTimeout(() => this.forceElection(), 800);
      } else {
        node.role = 'OFFLINE';
        this.logRPC(`💀 [CRASH] Node ${nodeId} killed!`);
      }
    } else {
      btn.textContent = 'Kill Node';
      btn.className = 'btn btn-sm btn-outline btn-block btn-kill';
      node.role = 'FOLLOWER';
      this.logRPC(`♻️ [RECOVER] Node ${nodeId} back online as Follower`);
    }

    this.updateUI();
  }

  _startHeartbeatSimulation() {
    setInterval(() => {
      const leader = this.nodes.find(n => n.role === 'LEADER' && n.alive);
      if (leader) {
        this.nodes.forEach(follower => {
          if (follower.id !== leader.id && follower.alive) {
            follower.term = leader.term;
          }
        });
      }
    }, 2000);
  }

  logRPC(msg) {
    if (!this.streamLog) return;
    const time = new Date().toLocaleTimeString();
    const line = document.createElement('div');
    line.style.marginBottom = '4px';
    line.innerHTML = `<span style="color: var(--text-muted);">[${time}]</span> ${msg}`;
    this.streamLog.appendChild(line);
    this.streamLog.scrollTop = this.streamLog.scrollHeight;
  }

  updateUI() {
    this.nodes.forEach(node => {
      const card = document.getElementById(`raft-card-${node.id}`);
      const roleBadge = document.getElementById(`role-node-${node.id}`);
      const termEl = document.getElementById(`term-node-${node.id}`);
      const commitEl = document.getElementById(`commit-node-${node.id}`);
      const logsEl = document.getElementById(`logs-node-${node.id}`);

      if (roleBadge) {
        roleBadge.textContent = node.role;
        roleBadge.className = node.role === 'LEADER' ? 'badge badge-warning' : node.role === 'OFFLINE' ? 'badge badge-danger' : 'badge badge-info';
      }

      if (card) {
        card.className = `card node-card ${node.role === 'LEADER' ? 'card-cyber' : ''}`;
        card.style.opacity = node.alive ? '1' : '0.4';
      }

      if (termEl) termEl.textContent = String(node.term);
      if (commitEl) commitEl.textContent = String(node.commit);
      if (logsEl) logsEl.textContent = `${node.logs} entries`;
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.raftApp = new RaftVisualizerApp();
});
