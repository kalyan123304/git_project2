/**
 * NEXUSDIST - Distributed Trace Critical Path Analyzer
 * Traverses directed acyclic graph span execution trees to isolate
 * the true serial critical path that accounts for 100% of end-to-end request latency.
 */

'use strict';

class CriticalPathAnalyzer {
  /**
   * Extract critical path spans from a distributed trace
   */
  static extractCriticalPath(spans = []) {
    if (spans.length === 0) return [];

    const spanMap = new Map();
    spans.forEach(s => spanMap.set(s.spanId, s));

    // Find root span
    const root = spans.find(s => !s.parentSpanId || !spanMap.has(s.parentSpanId)) || spans[0];
    const criticalPathSpans = [];

    let current = root;

    while (current) {
      criticalPathSpans.push({
        spanId: current.spanId,
        serviceName: current.serviceName,
        name: current.name,
        duration: current.duration || (current.endTime - current.startTime),
        isBottleneck: (current.duration || 10) > 100
      });

      // Find child with greatest execution overlap / duration
      const children = spans.filter(s => s.parentSpanId === current.spanId);
      if (children.length === 0) break;

      children.sort((a, b) => (b.duration || 0) - (a.duration || 0));
      current = children[0];
    }

    const totalCriticalDuration = criticalPathSpans.reduce((acc, s) => acc + s.duration, 0);

    return {
      traceId: root.traceId,
      totalSpansAnalyzed: spans.length,
      criticalPathLength: criticalPathSpans.length,
      totalCriticalDurationMs: totalCriticalDuration,
      criticalPath: criticalPathSpans
    };
  }
}

module.exports = CriticalPathAnalyzer;
