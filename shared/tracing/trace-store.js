/**
 * NEXUSDIST Centralized In-Memory Trace Store & Waterfall Tree Builder
 */

class TraceStore {
  constructor(maxTraces = 2000) {
    this.maxTraces = maxTraces;
    this.traces = new Map(); // traceId -> Array of span JSONs
    this.traceOrder = [];    // traceId insertion order for eviction
  }

  ingestSpan(span) {
    if (!span || !span.traceId) return;

    const traceId = span.traceId;
    if (!this.traces.has(traceId)) {
      this.traces.set(traceId, []);
      this.traceOrder.push(traceId);

      if (this.traceOrder.length > this.maxTraces) {
        const oldest = this.traceOrder.shift();
        this.traces.delete(oldest);
      }
    }

    const spans = this.traces.get(traceId);
    // Replace if already exists with same spanId or append
    const existingIdx = spans.findIndex(s => s.spanId === span.spanId);
    if (existingIdx !== -1) {
      spans[existingIdx] = span;
    } else {
      spans.push(span);
    }
  }

  getTrace(traceId) {
    const rawSpans = this.traces.get(traceId);
    if (!rawSpans || rawSpans.length === 0) return null;

    // Build hierarchical tree
    const spanMap = new Map();
    let rootSpan = null;
    let totalDurationMs = 0;
    const servicesInvolved = new Set();
    let hasError = false;

    for (const s of rawSpans) {
      spanMap.set(s.spanId, { ...s, children: [] });
      servicesInvolved.add(s.serviceName);
      if (s.status && s.status.code === 'ERROR') hasError = true;
    }

    for (const s of rawSpans) {
      const node = spanMap.get(s.spanId);
      if (s.parentSpanId && spanMap.has(s.parentSpanId)) {
        spanMap.get(s.parentSpanId).children.push(node);
      } else if (!rootSpan || (s.kind === 'SERVER' && !s.parentSpanId)) {
        rootSpan = node;
      }
    }

    if (!rootSpan && rawSpans.length > 0) {
      rootSpan = spanMap.get(rawSpans[0].spanId);
    }

    // Calculate total trace duration
    const minStart = Math.min(...rawSpans.map(s => new Date(s.startTime).getTime()));
    const maxEnd = Math.max(...rawSpans.map(s => s.endTime ? new Date(s.endTime).getTime() : new Date(s.startTime).getTime() + (s.durationMs || 0)));
    totalDurationMs = Math.max(0, maxEnd - minStart);

    return {
      traceId,
      rootSpanName: rootSpan ? rootSpan.name : 'unknown',
      rootService: rootSpan ? rootSpan.serviceName : 'unknown',
      startTime: new Date(minStart).toISOString(),
      endTime: new Date(maxEnd).toISOString(),
      totalDurationMs: Math.round(totalDurationMs * 100) / 100,
      spanCount: rawSpans.length,
      services: Array.from(servicesInvolved),
      hasError,
      rootSpan,
      spans: rawSpans
    };
  }

  queryTraces(options = {}) {
    const {
      serviceName = null,
      hasError = null,
      minDurationMs = 0,
      limit = 50,
      offset = 0
    } = options;

    const results = [];
    const ordered = [...this.traceOrder].reverse();

    for (const traceId of ordered) {
      const trace = this.getTrace(traceId);
      if (!trace) continue;

      if (serviceName && !trace.services.includes(serviceName)) continue;
      if (hasError !== null && trace.hasError !== hasError) continue;
      if (minDurationMs > 0 && trace.totalDurationMs < minDurationMs) continue;

      results.push({
        traceId: trace.traceId,
        rootSpanName: trace.rootSpanName,
        rootService: trace.rootService,
        startTime: trace.startTime,
        totalDurationMs: trace.totalDurationMs,
        spanCount: trace.spanCount,
        services: trace.services,
        hasError: trace.hasError
      });

      if (results.length >= offset + limit) break;
    }

    return {
      total: this.traceOrder.length,
      filtered: results.length,
      traces: results.slice(offset, offset + limit)
    };
  }

  clear() {
    this.traces.clear();
    this.traceOrder = [];
  }
}

const defaultTraceStore = new TraceStore(3000);

module.exports = {
  TraceStore,
  traceStore: defaultTraceStore
};
