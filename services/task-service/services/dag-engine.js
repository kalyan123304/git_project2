/**
 * NEXUSDIST Directed Acyclic Graph (DAG) Task Dependency Engine
 * Validates graph cycles (Kahn's Topological Sort) and executes dependent tasks in parallel phases
 */

const { prefixedId } = require('../../../shared/utils/id-generator');
const { getLogger } = require('../../../shared/utils/logger');
const { ValidationError } = require('../../../shared/constants/errors');

class DAGEngine {
  constructor() {
    this.logger = getLogger('dag-engine');
  }

  /**
   * Validates that task nodes form a valid DAG with no cycles
   */
  validateDAG(nodes = [], edges = []) {
    // edges: [{ from: 'nodeA', to: 'nodeB' }] means B depends on A
    const inDegree = new Map();
    const adjList = new Map();

    for (const node of nodes) {
      inDegree.set(node.id, 0);
      adjList.set(node.id, []);
    }

    for (const edge of edges) {
      if (!inDegree.has(edge.from) || !inDegree.has(edge.to)) {
        throw new ValidationError(`Edge references unknown node: ${edge.from} -> ${edge.to}`);
      }
      adjList.get(edge.from).push(edge.to);
      inDegree.set(edge.to, inDegree.get(edge.to) + 1);
    }

    // Kahn's Algorithm
    const queue = [];
    for (const [nodeId, degree] of inDegree.entries()) {
      if (degree === 0) queue.push(nodeId);
    }

    const executionOrder = [];
    while (queue.length > 0) {
      const u = queue.shift();
      executionOrder.push(u);

      for (const v of adjList.get(u)) {
        inDegree.set(v, inDegree.get(v) - 1);
        if (inDegree.get(v) === 0) {
          queue.push(v);
        }
      }
    }

    if (executionOrder.length !== nodes.length) {
      throw new ValidationError('Cyclic dependency detected in task DAG');
    }

    return executionOrder;
  }
}

module.exports = new DAGEngine();
