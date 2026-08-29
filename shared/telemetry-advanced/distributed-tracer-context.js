/**
 * NEXUSDIST - W3C Trace Context Specification Propagator
 * Parses and injects `traceparent` (version-traceid-parentid-traceflags)
 * and `tracestate` headers across cross-service HTTP, gRPC, and WebSocket boundaries.
 */

'use strict';

const crypto = require('crypto');

class W3CTraceContext {
  constructor(traceId = null, spanId = null, traceFlags = '01') {
    this.version = '00';
    this.traceId = traceId || crypto.randomBytes(16).toString('hex');
    this.spanId = spanId || crypto.randomBytes(8).toString('hex');
    this.traceFlags = traceFlags; // '01' = sampled
    this.traceState = new Map();  // vendor keys -> values
  }

  /**
   * Serialize to standard W3C `traceparent` header string
   * Format: `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`
   */
  toTraceparent() {
    return `${this.version}-${this.traceId}-${this.spanId}-${this.traceFlags}`;
  }

  toTracestate() {
    const pairs = [];
    for (const [k, v] of this.traceState.entries()) {
      pairs.push(`${k}=${v}`);
    }
    return pairs.join(',');
  }

  /**
   * Parse incoming HTTP headers
   */
  static parse(headers = {}) {
    const parentHeader = headers['traceparent'] || headers['x-traceparent'];
    if (!parentHeader) {
      return new W3CTraceContext(); // Generate new root trace
    }

    const parts = parentHeader.trim().split('-');
    if (parts.length < 4) {
      return new W3CTraceContext();
    }

    const [version, traceId, spanId, traceFlags] = parts;
    const ctx = new W3CTraceContext(traceId, spanId, traceFlags);
    ctx.version = version;

    const stateHeader = headers['tracestate'] || headers['x-tracestate'];
    if (stateHeader) {
      stateHeader.split(',').forEach(pair => {
        const [k, v] = pair.trim().split('=');
        if (k && v) ctx.traceState.set(k, v);
      });
    }

    return ctx;
  }

  /**
   * Create child span context for downstream outbound RPC
   */
  createChildSpan() {
    const childSpanId = crypto.randomBytes(8).toString('hex');
    const child = new W3CTraceContext(this.traceId, childSpanId, this.traceFlags);
    child.traceState = new Map(this.traceState);
    return child;
  }
}

module.exports = W3CTraceContext;
