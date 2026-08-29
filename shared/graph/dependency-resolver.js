/**
 * NEXUSDIST - Service Mesh Dependency Graph & Topology Engine
 * Implements Kahn's Topological Sort and Tarjan's Strongly Connected Components (SCC)
 * to detect circular service dependencies, compute deployment startup order, and cascade blast radius.
 */

'use strict';

class DependencyResolver {
  /**
   * Topological Sort using Kahn's Algorithm
   */
  static topologicalSort(nodes, edges = []) {
    const inDegree = new Map();
    const adj = new Map();

    nodes.forEach(n => {
      inDegree.set(n, 0);
      adj.set(n, []);
    });

    edges.forEach(([u, v]) => {
      if (adj.has(u) && inDegree.has(v)) {
        adj.get(u).push(v);
        inDegree.set(v, inDegree.get(v) + 1);
      }
    });

    const queue = [];
    for (const [node, deg] of inDegree.entries()) {
      if (deg === 0) queue.push(node);
    }

    const sortedOrder = [];
    while (queue.length > 0) {
      const u = queue.shift();
      sortedOrder.push(u);

      for (const v of adj.get(u) || []) {
        inDegree.set(v, inDegree.get(v) - 1);
        if (inDegree.get(v) === 0) {
          queue.push(v);
        }
      }
    }

    const hasCycle = sortedOrder.length !== nodes.length;
    return {
      success: !hasCycle,
      order: sortedOrder,
      hasCycle
    };
  }

  /**
   * Tarjan's Strongly Connected Components (Cycle and circular dependency detector)
   */
  static findStronglyConnectedComponents(nodes, edges = []) {
    let index = 0;
    const stack = [];
    const onStack = new Set();
    const indices = new Map();
    const lowlink = new Map();
    const sccs = [];

    const adj = new Map();
    nodes.forEach(n => adj.set(n, []));
    edges.forEach(([u, v]) => {
      if (adj.has(u)) adj.get(u).push(v);
    });

    const strongConnect = (v) => {
      indices.set(v, index);
      lowlink.set(v, index);
      index++;
      stack.push(v);
      onStack.add(v);

      for (const w of adj.get(v) || []) {
        if (!indices.has(w)) {
          strongConnect(w);
          lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
        } else if (onStack.has(w)) {
          lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
        }
      }

      if (lowlink.get(v) === indices.get(v)) {
        const component = [];
        let w;
        do {
          w = stack.pop();
          onStack.delete(w);
          component.push(w);
        } while (w !== v);

        sccs.push(component);
      }
    };

    for (const node of nodes) {
      if (!indices.has(node)) {
        strongConnect(node);
      }
    }

    const circularDependencies = sccs.filter(c => c.length > 1);
    return {
      allComponents: sccs,
      circularDependencies,
      hasCircularDependencies: circularDependencies.length > 0
    };
  }

  /**
   * Compute failure blast radius (all downstream dependent services affected if source fails)
   */
  static calculateBlastRadius(sourceNode, edges = []) {
    const adj = new Map();
    edges.forEach(([u, v]) => {
      if (!adj.has(u)) adj.set(u, []);
      adj.get(u).push(v);
    });

    const visited = new Set([sourceNode]);
    const queue = [sourceNode];

    while (queue.length > 0) {
      const cur = queue.shift();
      for (const downstream of adj.get(cur) || []) {
        if (!visited.has(downstream)) {
          visited.add(downstream);
          queue.push(downstream);
        }
      }
    }

    visited.delete(sourceNode);
    return {
      failedService: sourceNode,
      affectedDownstreamServices: Array.from(visited),
      blastRadiusCount: visited.size
    };
  }
}

module.exports = DependencyResolver;
