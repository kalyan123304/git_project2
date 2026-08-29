/**
 * NEXUSDIST - Smooth Weighted Round-Robin Load Balancer
 * Implements Nginx's smooth weighted round-robin selection algorithm.
 * Distributes requests evenly across heterogeneous servers according to assigned weights
 * without creating consecutive request bursts to high-weight nodes.
 */

'use strict';

class WeightedNode {
  constructor(id, weight = 1, address = 'localhost:3000') {
    this.id = id;
    this.weight = Math.max(1, weight); // Configured static weight
    this.currentWeight = 0;           // Dynamically updated weight
    this.effectiveWeight = this.weight;
    this.address = address;
    this.activeConnections = 0;
    this.totalRequestsServed = 0;
    this.isHealthy = true;
  }
}

class SmoothWeightedRoundRobinBalancer {
  constructor(nodes = []) {
    this.nodes = [];
    nodes.forEach(n => this.addNode(n.id || n, n.weight || 1, n.address));
  }

  addNode(id, weight = 1, address = 'localhost:3000') {
    const node = new WeightedNode(id, weight, address);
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

  setNodeHealth(id, isHealthy) {
    const node = this.nodes.find(n => n.id === id);
    if (node) {
      node.isHealthy = isHealthy;
    }
  }

  /**
   * Nginx Smooth Weighted Round-Robin Selection:
   * 1. For each healthy node, currentWeight += effectiveWeight
   * 2. Select node with maximum currentWeight
   * 3. Selected node currentWeight -= sum(effectiveWeights of all healthy nodes)
   */
  select() {
    const healthyNodes = this.nodes.filter(n => n.isHealthy);
    if (healthyNodes.length === 0) return null;
    if (healthyNodes.length === 1) return healthyNodes[0];

    let totalWeight = 0;
    let bestNode = null;

    for (const node of healthyNodes) {
      node.currentWeight += node.effectiveWeight;
      totalWeight += node.effectiveWeight;

      if (bestNode === null || node.currentWeight > bestNode.currentWeight) {
        bestNode = node;
      }
    }

    if (bestNode) {
      bestNode.currentWeight -= totalWeight;
      bestNode.activeConnections++;
      bestNode.totalRequestsServed++;
    }

    return bestNode;
  }

  release(nodeId) {
    const node = this.nodes.find(n => n.id === nodeId);
    if (node && node.activeConnections > 0) {
      node.activeConnections--;
    }
  }

  getSnapshot() {
    return {
      type: 'SmoothWeightedRoundRobin',
      nodeCount: this.nodes.length,
      nodes: this.nodes.map(n => ({
        id: n.id,
        address: n.address,
        weight: n.weight,
        currentWeight: n.currentWeight,
        activeConnections: n.activeConnections,
        totalRequestsServed: n.totalRequestsServed,
        isHealthy: n.isHealthy
      }))
    };
  }
}

module.exports = {
  WeightedNode,
  SmoothWeightedRoundRobinBalancer
};
