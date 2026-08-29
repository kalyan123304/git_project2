/**
 * NEXUSDIST - Hierarchical Navigable Small World (HNSW) Vector Index
 * High-performance Approximate Nearest Neighbor (ANN) vector search engine.
 * Implements multi-layer skip graphs, cosine similarity, Euclidean distance,
 * and heuristic neighbor selection for embedding search.
 */

'use strict';

class VectorMath {
  static euclideanDistance(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }
    return Math.sqrt(sum);
  }

  static cosineDistance(a, b) {
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    const similarity = dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1e-9);
    return 1 - similarity;
  }
}

class HNSWNode {
  constructor(id, vector, maxLayer) {
    this.id = id;
    this.vector = vector;
    this.maxLayer = maxLayer;
    this.neighbors = new Array(maxLayer + 1).fill(null).map(() => []); // layer -> Array<HNSWNode>
  }
}

class HNSWIndex {
  constructor(options = {}) {
    this.dimension = options.dimension || 128;
    this.M = options.M || 16;             // Max outgoing edges per node
    this.efConstruction = options.efConstruction || 64; // Size of dynamic candidate list during construction
    this.efSearch = options.efSearch || 32;             // Size of candidate list during search
    this.mL = 1 / Math.log(this.M);      // Layer normalization factor

    this.nodes = new Map(); // id -> HNSWNode
    this.entryPoint = null;
    this.metric = options.metric === 'cosine' ? VectorMath.cosineDistance : VectorMath.euclideanDistance;
  }

  _getRandomLayer() {
    const r = Math.random();
    return Math.floor(-Math.log(r) * this.mL);
  }

  insert(id, vector) {
    const nodeLayer = this._getRandomLayer();
    const newNode = new HNSWNode(id, vector, nodeLayer);
    this.nodes.set(id, newNode);

    if (!this.entryPoint) {
      this.entryPoint = newNode;
      return newNode;
    }

    let currObj = this.entryPoint;
    let currDist = this.metric(vector, currObj.vector);

    // 1. Top layers: Greedy search down to nodeLayer
    for (let layer = this.entryPoint.maxLayer; layer > nodeLayer; layer--) {
      let changed = true;
      while (changed) {
        changed = false;
        for (const neighbor of currObj.neighbors[layer]) {
          const d = this.metric(vector, neighbor.vector);
          if (d < currDist) {
            currDist = d;
            currObj = neighbor;
            changed = true;
          }
        }
      }
    }

    // 2. Insert into layers from min(top, nodeLayer) down to 0
    for (let layer = Math.min(this.entryPoint.maxLayer, nodeLayer); layer >= 0; layer--) {
      const candidates = this._searchLayer(currObj, vector, this.efConstruction, layer);

      // Connect newNode to closest M candidates
      const neighborsToConnect = candidates.slice(0, this.M);
      for (const { node: neighbor } of neighborsToConnect) {
        newNode.neighbors[layer].push(neighbor);
        neighbor.neighbors[layer].push(newNode);

        // Prune neighbor edges if exceeded M
        if (neighbor.neighbors[layer].length > this.M) {
          neighbor.neighbors[layer].sort((a, b) => this.metric(neighbor.vector, a.vector) - this.metric(neighbor.vector, b.vector));
          neighbor.neighbors[layer] = neighbor.neighbors[layer].slice(0, this.M);
        }
      }

      if (candidates.length > 0) {
        currObj = candidates[0].node;
      }
    }

    if (nodeLayer > this.entryPoint.maxLayer) {
      this.entryPoint = newNode;
    }

    return newNode;
  }

  _searchLayer(entryPoint, queryVector, ef, layer) {
    const visited = new Set([entryPoint.id]);
    const candidates = [{ node: entryPoint, dist: this.metric(queryVector, entryPoint.vector) }];
    const nearestResults = [{ node: entryPoint, dist: candidates[0].dist }];

    while (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      const current = candidates.shift();

      nearestResults.sort((a, b) => a.dist - b.dist);
      const furthestResultDist = nearestResults[nearestResults.length - 1].dist;

      if (current.dist > furthestResultDist && nearestResults.length >= ef) {
        break;
      }

      for (const neighbor of current.node.neighbors[layer] || []) {
        if (!visited.has(neighbor.id)) {
          visited.add(neighbor.id);
          const d = this.metric(queryVector, neighbor.vector);

          if (d < furthestResultDist || nearestResults.length < ef) {
            candidates.push({ node: neighbor, dist: d });
            nearestResults.push({ node: neighbor, dist: d });
            nearestResults.sort((a, b) => a.dist - b.dist);
            if (nearestResults.length > ef) {
              nearestResults.pop();
            }
          }
        }
      }
    }

    return nearestResults;
  }

  /**
   * Approximate Nearest Neighbor Search
   */
  search(queryVector, k = 10) {
    if (!this.entryPoint) return [];

    let currObj = this.entryPoint;
    let currDist = this.metric(queryVector, currObj.vector);

    for (let layer = this.entryPoint.maxLayer; layer > 0; layer--) {
      let changed = true;
      while (changed) {
        changed = false;
        for (const neighbor of currObj.neighbors[layer]) {
          const d = this.metric(queryVector, neighbor.vector);
          if (d < currDist) {
            currDist = d;
            currObj = neighbor;
            changed = true;
          }
        }
      }
    }

    const results = this._searchLayer(currObj, queryVector, Math.max(k, this.efSearch), 0);
    return results.slice(0, k).map(r => ({
      id: r.node.id,
      distance: Math.round(r.dist * 10000) / 10000,
      score: Math.round((1 / (1 + r.dist)) * 10000) / 10000
    }));
  }

  getSnapshot() {
    return {
      totalVectors: this.nodes.size,
      dimension: this.dimension,
      maxGraphLayer: this.entryPoint ? this.entryPoint.maxLayer : 0,
      M: this.M,
      efConstruction: this.efConstruction,
      efSearch: this.efSearch
    };
  }
}

module.exports = {
  VectorMath,
  HNSWNode,
  HNSWIndex
};
