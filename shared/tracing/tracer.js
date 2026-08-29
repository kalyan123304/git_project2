/**
 * NEXUSDIST Tracer Engine
 * Manages active spans, scope propagation, span creation, and exporter dispatch
 */

const TraceContext = require('./trace-context');
const { Span, SpanKind } = require('./span');
const Sampler = require('./sampler');
const { getLogger } = require('../utils/logger');

class Tracer {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.sampler = options.sampler || new Sampler(options);
    this.logger = getLogger(`tracer:${serviceName}`);
    this.spanListeners = [];
  }

  onSpanEnded(listener) {
    if (typeof listener === 'function') {
      this.spanListeners.push(listener);
    }
  }

  /**
   * Starts a new root or child span
   */
  startSpan(name, options = {}) {
    let context;
    if (options.parentContext instanceof TraceContext) {
      context = options.parentContext.createChildContext();
    } else if (options.parentContext && typeof options.parentContext === 'object') {
      context = new TraceContext(options.parentContext);
    } else {
      const sampled = this.sampler.shouldSample();
      context = new TraceContext({ sampled });
    }

    const span = new Span(name, context, {
      kind: options.kind || SpanKind.INTERNAL,
      serviceName: this.serviceName,
      attributes: {
        'service.name': this.serviceName,
        ...options.attributes
      },
      tracer: this
    });

    return span;
  }

  /**
   * Helper to wrap an async function in a span
   */
  async withSpan(name, options, fn) {
    if (typeof options === 'function') {
      fn = options;
      options = {};
    }

    const span = this.startSpan(name, options);
    try {
      const result = await fn(span);
      return result;
    } catch (err) {
      span.recordException(err);
      throw err;
    } finally {
      span.end();
    }
  }

  _notifySpanEnded(span) {
    const jsonSpan = span.toJSON();
    for (const listener of this.spanListeners) {
      try {
        listener(jsonSpan);
      } catch (err) {
        this.logger.error(`Error in span listener: ${err.message}`);
      }
    }
  }
}

// Global tracer registry
const tracers = new Map();

function getTracer(serviceName) {
  if (!tracers.has(serviceName)) {
    tracers.set(serviceName, new Tracer(serviceName));
  }
  return tracers.get(serviceName);
}

module.exports = {
  Tracer,
  getTracer
};
