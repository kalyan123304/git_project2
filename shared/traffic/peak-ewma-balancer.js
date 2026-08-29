/**
 * NEXUSDIST - Peak EWMA (Exponentially Weighted Moving Average) Load Balancer
 * Implements Finagle's latency-aware load balancing algorithm.
 * Selects nodes based on predicted latency computed from historical EWMA response times
 * and penalizes nodes proportional to their active concurrent in-flight requests.
 */

'use strict';

class EWMAServerNode {
  constructor(id, address = 'localhost:3000', decayFactor = 0.8) {
    this.id = id;
    this.address = address;
    this.decayFactor = decayFactor;

    this.activeRequests = 0;
    this.rttEWMA = 50.0; // Baseline 50ms
    this.peakRTT = 50.0;
    this.lastUpdateTime = Date.now();
    this.isHealthy = true;
    this.totalServed = 0;
  }

  recordLatency(latencyMs) {
    const now = Date.now();
    const elapsed = (now - this.lastUpdateTime) / 1000;
    this.lastUpdateTime = now;

    // Decay peak RTT over time
    const weight = Math.exp(-elapsed / 10.0);
    this.peakRTT = Math.max(latencyMs, this.peakRTT * weight);

    // Update EWMA
    this.rttEWMA = (this.decayFactor * this.rttEWMA) + ((1 - this.decayFactor) * latencyMs);
    this.totalServed++;
  }

  /**
   * Cost function: Peak EWMA Latency multiplied by (activeRequests + 1)^2
   */
  getCost() {
    const penalty = Math.pow(this.activeRequests + 1, 2);
    return Math.max(this.rttEWMA, this.peakRTT) * penalty;
  }
}

class PeakEWMALoadBalancer {
  constructor(nodes = []) {
    this.nodes = [];
    nodes.forEach(n => this.addNode(n.id || n, n.address));
  }

  addNode(id, address = 'localhost:3000') {
    const node = new EWMAServerNode(id, address);
    this.nodes.push(node);
    return node;
  }

  removeNode(id) {
    const idx = this.nodes.findIndex(n => n.id === id);
    if (idx !== -1) {
      return this.nodes.splice(idx, 1)[0];
    }
    return null;
  }

  select() {
    const healthy = this.nodes.filter(n => n.isHealthy);
    if (healthy.length === 0) return null;
    if (healthy.length === 1) {
      healthy[0].activeRequests++;
      return healthy[0];
    }

    // Power of Two Choices (P2C) with Peak EWMA cost
    const idx1 = Math.floor(Math.random() * healthy.length);
    let idx2 = Math.floor(Math.random() * healthy.length);
    if (idx1 === idx2 && healthy.length > 1) {
      idx2 = (idx1 + 1) % healthy.length;
    }

    const node1 = healthy[idx1];
    const node2 = healthy[idx2];

    const chosen = node1.getCost() <= node2.getCost() ? node1 : node2;
    chosen.activeRequests++;
    return chosen;
  }

  release(nodeId, latencyMs) {
    const node = this.nodes.find(n => n.id === nodeId);
    if (node) {
      if (node.activeRequests > 0) node.activeRequests--;
      if (latencyMs !== undefined) {
        node.recordLatency(latencyMs);
      }
    }
  }

  getSnapshot() {
    return {
      type: 'PeakEWMA_P2C',
      nodeCount: this.nodes.length,
      nodes: this.nodes.map(n => ({
        id: n.id,
        address: n.address,
        activeRequests: n.activeRequests,
        rttEWMA: Math.round(n.rttEWMA * 100) / 100,
        peakRTT: Math.round(n.peakRTT * 100) / 100,
        cost: Math.round(n.getCost() * 100) / 100,
        totalServed: n.totalServed,
        isHealthy: n.isHealthy
      }))
    };
  }
}

module.exports = {
  EWMAServerNode,
  PeakEWMALoadBalancer
};
