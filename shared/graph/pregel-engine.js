/**
 * NEXUSDIST - Bulk-Synchronous Parallel (BSP) Graph Engine (Google Pregel)
 * Vertex-centric distributed graph processing framework.
 * Vertices compute locally, send messages along outgoing edges, and vote to halt.
 * Includes built-in algorithms: PageRank, Single-Source Shortest Path (SSSP),
 * and Connected Components.
 */

'use strict';

class Vertex {
  constructor(id, value = 0) {
    this.id = id;
    this.value = value;
    this.outgoingEdges = new Map(); // targetId -> weight
    this.inbox = [];                // Messages received for current superstep
    this.outbox = [];               // Messages to send for next superstep
    this.isHalted = false;
  }

  addEdge(targetId, weight = 1) {
    this.outgoingEdges.set(targetId, weight);
  }

  sendMessageTo(targetId, message) {
    this.outbox.push({ targetId, message, from: this.id });
  }

  voteToHalt() {
    this.isHalted = true;
  }
}

class PregelEngine {
  constructor(vertices = []) {
    this.vertices = new Map();
    vertices.forEach(v => this.vertices.set(v.id, v));
    this.superstep = 0;
  }

  addVertex(v) {
    this.vertices.set(v.id, v);
    return v;
  }

  /**
   * Run computation until all vertices halt or maxSupersteps is reached
   */
  run(computeFn, maxSupersteps = 30) {
    while (this.superstep < maxSupersteps) {
      let activeCount = 0;

      // 1. Compute phase on all vertices
      for (const vertex of this.vertices.values()) {
        if (!vertex.isHalted || vertex.inbox.length > 0) {
          vertex.isHalted = false; // Active
          activeCount++;
          computeFn(vertex, vertex.inbox, this.superstep);
          vertex.inbox = []; // Clear consumed inbox
        }
      }

      if (activeCount === 0) {
        break; // All vertices voted to halt and inboxes are empty -> Converged!
      }

      // 2. Barrier Synchronization & Message Dispatch Phase
      for (const vertex of this.vertices.values()) {
        for (const msg of vertex.outbox) {
          const target = this.vertices.get(msg.targetId);
          if (target) {
            target.inbox.push(msg.message);
          }
        }
        vertex.outbox = [];
      }

      this.superstep++;
    }

    return {
      superstepsCompleted: this.superstep,
      converged: this.superstep < maxSupersteps,
      vertexResults: Array.from(this.vertices.values()).map(v => ({ id: v.id, value: v.value }))
    };
  }

  /**
   * Built-in: PageRank Algorithm
   */
  static runPageRank(graphEngine, dampingFactor = 0.85, maxIterations = 20) {
    const numVertices = graphEngine.vertices.size;
    const initialRank = 1.0 / numVertices;

    for (const v of graphEngine.vertices.values()) {
      v.value = initialRank;
    }

    return graphEngine.run((vertex, messages, step) => {
      if (step >= 1 && messages.length > 0) {
        const sumOfIncoming = messages.reduce((a, b) => a + b, 0);
        vertex.value = ((1 - dampingFactor) / numVertices) + (dampingFactor * sumOfIncoming);
      }

      if (step < maxIterations) {
        const numEdges = vertex.outgoingEdges.size;
        if (numEdges > 0) {
          const share = vertex.value / numEdges;
          for (const targetId of vertex.outgoingEdges.keys()) {
            vertex.sendMessageTo(targetId, share);
          }
        }
      } else {
        vertex.voteToHalt();
      }
    }, maxIterations);
  }

  /**
   * Built-in: Single-Source Shortest Path (SSSP)
   */
  static runSSSP(graphEngine, sourceVertexId) {
    for (const v of graphEngine.vertices.values()) {
      v.value = (v.id === sourceVertexId) ? 0 : Infinity;
    }

    return graphEngine.run((vertex, messages, step) => {
      let minDist = vertex.value;
      for (const msg of messages) {
        if (msg < minDist) minDist = msg;
      }

      if (minDist < vertex.value || step === 0) {
        vertex.value = minDist;
        for (const [targetId, weight] of vertex.outgoingEdges.entries()) {
          vertex.sendMessageTo(targetId, minDist + weight);
        }
      }

      vertex.voteToHalt();
    }, 50);
  }
}

module.exports = {
  Vertex,
  PregelEngine
};
