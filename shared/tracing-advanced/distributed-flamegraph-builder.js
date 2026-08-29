/**
 * NEXUSDIST - Distributed Flamegraph Profile Builder
 * Aggregates distributed trace span trees into hierarchical call frames
 * suitable for Brenda Gregg / D3 flamegraph canvas rendering.
 */

'use strict';

class FlamegraphNode {
  constructor(name, value = 0) {
    this.name = name;
    this.value = value; // Duration in milliseconds
    this.children = [];
  }

  addChild(node) {
    this.children.push(node);
    return node;
  }
}

class DistributedFlamegraphBuilder {
  /**
   * Convert flat span array into hierarchical Flamegraph root
   */
  static buildFromSpans(spans = []) {
    if (spans.length === 0) return new FlamegraphNode('root', 0);

    const spanMap = new Map();
    spans.forEach(s => spanMap.set(s.spanId, s));

    const rootSpans = spans.filter(s => !s.parentSpanId || !spanMap.has(s.parentSpanId));
    const rootNode = new FlamegraphNode('root', 0);

    const buildTree = (span, parentNode) => {
      const duration = span.duration || (span.endTime - span.startTime) || 1;
      const flameNode = new FlamegraphNode(`${span.serviceName}:${span.name}`, duration);
      parentNode.addChild(flameNode);

      const children = spans.filter(s => s.parentSpanId === span.spanId);
      for (const ch of children) {
        buildTree(ch, flameNode);
      }
    };

    for (const r of rootSpans) {
      buildTree(r, rootNode);
    }

    // Recompute parent values
    const computeTotal = (node) => {
      if (node.children.length === 0) return node.value;
      const childTotal = node.children.reduce((acc, c) => acc + computeTotal(c), 0);
      node.value = Math.max(node.value, childTotal);
      return node.value;
    };

    computeTotal(rootNode);
    return rootNode;
  }
}

module.exports = {
  FlamegraphNode,
  DistributedFlamegraphBuilder
};
