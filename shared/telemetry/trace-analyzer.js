/**
 * NEXUSDIST - Distributed Trace Graph Analyzer
 * Constructs span DAG trees, calculates the Critical Path, detects service bottlenecks,
 * and identifies microservice cascading latency anomalies.
 */

'use strict';

class SpanNode {
  constructor(span) {
    this.spanId = span.spanId;
    this.parentSpanId = span.parentSpanId || null;
    this.name = span.name;
    this.serviceName = span.serviceName || span.tags?.service || 'unknown';
    this.startTime = span.startTime;
    this.endTime = span.endTime;
    this.durationMs = span.durationMs || (span.endTime - span.startTime);
    this.status = span.status || 'OK';
    this.tags = span.tags || {};
    this.events = span.events || [];

    this.children = [];
    this.exclusiveDurationMs = this.durationMs; // Self time excluding children
  }
}

class TraceAnalyzer {
  constructor(traceSpans = []) {
    this.rawSpans = traceSpans;
    this.rootNode = null;
    this.spanMap = new Map();
    this._buildTree();
  }

  _buildTree() {
    if (this.rawSpans.length === 0) return;

    // Index all spans
    for (const span of this.rawSpans) {
      const node = new SpanNode(span);
      this.spanMap.set(node.spanId, node);
    }

    // Link parents and children
    for (const node of this.spanMap.values()) {
      if (node.parentSpanId && this.spanMap.has(node.parentSpanId)) {
        const parent = this.spanMap.get(node.parentSpanId);
        parent.children.push(node);
      } else {
        if (!this.rootNode || node.startTime < this.rootNode.startTime) {
          this.rootNode = node;
        }
      }
    }

    // Calculate self/exclusive time
    this._calculateExclusiveTime(this.rootNode);
  }

  _calculateExclusiveTime(node) {
    if (!node) return;
    let childSum = 0;
    for (const child of node.children) {
      this._calculateExclusiveTime(child);
      childSum += child.durationMs;
    }
    node.exclusiveDurationMs = Math.max(0, node.durationMs - childSum);
  }

  /**
   * Calculate the Critical Path (the sequence of dependent spans that determined overall trace latency)
   */
  getCriticalPath() {
    if (!this.rootNode) return [];

    const path = [];
    let current = this.rootNode;

    while (current) {
      path.push({
        spanId: current.spanId,
        serviceName: current.serviceName,
        name: current.name,
        durationMs: current.durationMs,
        exclusiveDurationMs: current.exclusiveDurationMs
      });

      if (current.children.length === 0) break;

      // Find the child with the longest duration that started after or concurrently
      let longestChild = null;
      for (const child of current.children) {
        if (!longestChild || child.durationMs > longestChild.durationMs) {
          longestChild = child;
        }
      }
      current = longestChild;
    }

    return path;
  }

  /**
   * Detect top bottleneck spans by self/exclusive time
   */
  getBottlenecks(topN = 5) {
    const allNodes = Array.from(this.spanMap.values());
    allNodes.sort((a, b) => b.exclusiveDurationMs - a.exclusiveDurationMs);

    return allNodes.slice(0, topN).map(n => ({
      spanId: n.spanId,
      name: n.name,
      serviceName: n.serviceName,
      durationMs: n.durationMs,
      exclusiveDurationMs: n.exclusiveDurationMs,
      percentageOfTotal: this.rootNode ? ((n.exclusiveDurationMs / this.rootNode.durationMs) * 100).toFixed(1) + '%' : '0%'
    }));
  }

  /**
   * Service latency breakdown
   */
  getServiceBreakdown() {
    const breakdown = {};
    for (const node of this.spanMap.values()) {
      if (!breakdown[node.serviceName]) {
        breakdown[node.serviceName] = {
          serviceName: node.serviceName,
          totalDurationMs: 0,
          selfDurationMs: 0,
          spanCount: 0,
          errorCount: 0
        };
      }
      breakdown[node.serviceName].totalDurationMs += node.durationMs;
      breakdown[node.serviceName].selfDurationMs += node.exclusiveDurationMs;
      breakdown[node.serviceName].spanCount++;
      if (node.status === 'ERROR') breakdown[node.serviceName].errorCount++;
    }

    return Object.values(breakdown);
  }

  getWaterfall() {
    if (!this.rootNode) return [];
    const rootStart = this.rootNode.startTime;
    const waterfall = [];

    const traverse = (node, depth = 0) => {
      waterfall.push({
        spanId: node.spanId,
        parentSpanId: node.parentSpanId,
        name: node.name,
        serviceName: node.serviceName,
        depth,
        offsetMs: Math.max(0, node.startTime - rootStart),
        durationMs: node.durationMs,
        exclusiveDurationMs: node.exclusiveDurationMs,
        status: node.status,
        tags: node.tags
      });

      for (const child of node.children) {
        traverse(child, depth + 1);
      }
    };

    traverse(this.rootNode, 0);
    return waterfall;
  }
}

module.exports = {
  SpanNode,
  TraceAnalyzer
};
