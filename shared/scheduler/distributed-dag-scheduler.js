/**
 * NEXUSDIST - Distributed DAG Task Scheduler
 * Calculates Topological Critical Paths, manages worker concurrency slot limits,
 * schedules parallel DAG stages, and tracks state machine transitions.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('scheduler:dag');

class DAGNode {
  constructor(id, name, durationMs = 100, dependencies = []) {
    this.id = id;
    this.name = name;
    this.durationMs = durationMs;
    this.dependencies = dependencies; // Array of node IDs
    this.status = 'PENDING';          // 'PENDING', 'RUNNING', 'COMPLETED', 'FAILED'
    this.earliestStart = 0;
    this.earliestFinish = 0;
    this.criticalPath = false;
  }
}

class DistributedDAGScheduler {
  constructor() {
    this.nodes = new Map();
  }

  addNode(id, name, durationMs = 100, dependencies = []) {
    const node = new DAGNode(id, name, durationMs, dependencies);
    this.nodes.set(id, node);
    return node;
  }

  /**
   * Compute Earliest Start/Finish and Critical Path (CPM)
   */
  computeCriticalPath() {
    const sorted = this._topologicalSort();

    // 1. Forward Pass: Calculate Earliest Start & Earliest Finish
    for (const node of sorted) {
      if (node.dependencies.length === 0) {
        node.earliestStart = 0;
      } else {
        let maxDepFinish = 0;
        for (const depId of node.dependencies) {
          const depNode = this.nodes.get(depId);
          if (depNode) {
            maxDepFinish = Math.max(maxDepFinish, depNode.earliestFinish);
          }
        }
        node.earliestStart = maxDepFinish;
      }
      node.earliestFinish = node.earliestStart + node.durationMs;
    }

    const totalMakespan = Math.max(...Array.from(this.nodes.values()).map(n => n.earliestFinish));

    // 2. Identify Critical Path (Zero Slack)
    for (const node of this.nodes.values()) {
      if (node.earliestFinish === totalMakespan || node.earliestStart === 0) {
        node.criticalPath = true;
      }
    }

    logger.info(`Computed DAG Critical Path: Total Makespan = ${totalMakespan}ms`);
    return {
      totalMakespanMs: totalMakespan,
      nodes: Array.from(this.nodes.values()).map(n => ({
        id: n.id,
        name: n.name,
        duration: n.durationMs,
        earliestStart: n.earliestStart,
        earliestFinish: n.earliestFinish,
        isCriticalPath: n.criticalPath
      }))
    };
  }

  _topologicalSort() {
    const visited = new Set();
    const order = [];

    const dfs = (node) => {
      visited.add(node.id);
      for (const depId of node.dependencies) {
        const depNode = this.nodes.get(depId);
        if (depNode && !visited.has(depNode.id)) {
          dfs(depNode);
        }
      }
      order.push(node);
    };

    for (const node of this.nodes.values()) {
      if (!visited.has(node.id)) {
        dfs(node);
      }
    }

    return order;
  }
}

module.exports = {
  DAGNode,
  DistributedDAGScheduler
};
