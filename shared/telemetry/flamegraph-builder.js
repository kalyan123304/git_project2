/**
 * NEXUSDIST - Distributed Trace Flamegraph Hierarchy Builder
 * Formats distributed trace spans into hierarchical flamegraph data models
 * compatible with D3, Canvas, and web visualizers.
 */

'use strict';

class FlamegraphBuilder {
  /**
   * Convert span list into hierarchical flamegraph node
   */
  static buildFlamegraph(spans) {
    if (!spans || spans.length === 0) {
      return { name: 'root', value: 0, children: [] };
    }

    const spanMap = new Map();
    let rootSpan = null;

    for (const span of spans) {
      spanMap.set(span.spanId, {
        spanId: span.spanId,
        name: `${span.serviceName || span.tags?.service || 'service'}: ${span.name}`,
        value: span.durationMs || (span.endTime - span.startTime) || 1,
        service: span.serviceName || span.tags?.service || 'unknown',
        status: span.status || 'OK',
        parentSpanId: span.parentSpanId,
        children: []
      });
    }

    for (const node of spanMap.values()) {
      if (node.parentSpanId && spanMap.has(node.parentSpanId)) {
        spanMap.get(node.parentSpanId).children.push(node);
      } else {
        rootSpan = node;
      }
    }

    return rootSpan || { name: 'root', value: 0, children: Array.from(spanMap.values()) };
  }

  /**
   * Convert to flat collapsed stack format for fast text visualizers
   */
  static toCollapsedStack(spans) {
    const root = this.buildFlamegraph(spans);
    const lines = [];

    const traverse = (node, currentPath) => {
      const newPath = currentPath ? `${currentPath};${node.name}` : node.name;
      if (node.children.length === 0) {
        lines.push(`${newPath} ${Math.round(node.value)}`);
      } else {
        for (const child of node.children) {
          traverse(child, newPath);
        }
      }
    };

    traverse(root, '');
    return lines.join('\n');
  }
}

module.exports = FlamegraphBuilder;
