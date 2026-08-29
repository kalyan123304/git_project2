/**
 * NEXUSDIST W3C TraceContext & Baggage Propagation
 * Conforms to W3C Trace Context recommendation (traceparent: version-trace_id-parent_id-trace_flags)
 */

const { traceId, spanId } = require('../utils/id-generator');

class TraceContext {
  constructor(options = {}) {
    this.version = options.version || '00';
    this.traceId = options.traceId || traceId();
    this.spanId = options.spanId || spanId();
    this.parentSpanId = options.parentSpanId || null;
    this.sampled = options.sampled !== undefined ? Boolean(options.sampled) : true;
    this.baggage = options.baggage ? { ...options.baggage } : {};
  }

  /**
   * Generates W3C traceparent header string (e.g. 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01)
   */
  toTraceParent() {
    const flags = this.sampled ? '01' : '00';
    return `${this.version}-${this.traceId}-${this.spanId}-${flags}`;
  }

  /**
   * Parses W3C traceparent header string
   */
  static fromTraceParent(headerValue) {
    if (!headerValue || typeof headerValue !== 'string') return null;
    const parts = headerValue.trim().split('-');
    if (parts.length !== 4) return null;

    const [version, tId, pId, flags] = parts;
    if (tId.length !== 32 || pId.length !== 16) return null;

    const sampled = (parseInt(flags, 16) & 1) === 1;
    return new TraceContext({
      version,
      traceId: tId,
      spanId: spanId(), // new child span ID
      parentSpanId: pId,
      sampled
    });
  }

  /**
   * Serializes baggage to W3C baggage header format
   */
  toBaggageHeader() {
    return Object.entries(this.baggage)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join(',');
  }

  /**
   * Parses W3C baggage header format
   */
  static parseBaggageHeader(headerValue) {
    const baggage = {};
    if (!headerValue || typeof headerValue !== 'string') return baggage;

    const pairs = headerValue.split(',');
    for (const pair of pairs) {
      const [k, v] = pair.split('=');
      if (k && v) {
        baggage[decodeURIComponent(k.trim())] = decodeURIComponent(v.trim());
      }
    }
    return baggage;
  }

  setBaggage(key, value) {
    this.baggage[key] = String(value);
    return this;
  }

  getBaggage(key) {
    return this.baggage[key];
  }

  createChildContext() {
    return new TraceContext({
      version: this.version,
      traceId: this.traceId,
      spanId: spanId(),
      parentSpanId: this.spanId,
      sampled: this.sampled,
      baggage: { ...this.baggage }
    });
  }

  toJSON() {
    return {
      traceId: this.traceId,
      spanId: this.spanId,
      parentSpanId: this.parentSpanId,
      sampled: this.sampled,
      baggage: this.baggage
    };
  }
}

module.exports = TraceContext;
