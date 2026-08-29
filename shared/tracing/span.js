/**
 * NEXUSDIST Distributed Tracing Span
 * Models span lifecycles, attributes, events, errors, and timing
 */

const TimeUtils = require('../utils/time');

const SpanKind = Object.freeze({
  INTERNAL: 'INTERNAL',
  SERVER: 'SERVER',
  CLIENT: 'CLIENT',
  PRODUCER: 'PRODUCER',
  CONSUMER: 'CONSUMER'
});

const SpanStatus = Object.freeze({
  UNSET: 'UNSET',
  OK: 'OK',
  ERROR: 'ERROR'
});

class Span {
  constructor(name, context, options = {}) {
    this.name = name;
    this.context = context;
    this.kind = options.kind || SpanKind.INTERNAL;
    this.serviceName = options.serviceName || 'unknown-service';

    this.startTime = Date.now();
    this.startHr = TimeUtils.hrtimeNanoseconds();
    this.endTime = null;
    this.durationMs = null;

    this.status = { code: SpanStatus.OK, description: '' };
    this.attributes = { ...options.attributes };
    this.events = [];
    this.ended = false;

    this.tracer = options.tracer || null;
  }

  setAttribute(key, value) {
    if (!this.ended) {
      this.attributes[key] = value;
    }
    return this;
  }

  setAttributes(attributes) {
    if (!this.ended && attributes && typeof attributes === 'object') {
      Object.assign(this.attributes, attributes);
    }
    return this;
  }

  addEvent(name, attributes = {}) {
    if (!this.ended) {
      this.events.push({
        name,
        timestamp: new Date().toISOString(),
        attributes
      });
    }
    return this;
  }

  recordException(error) {
    if (!this.ended && error) {
      this.status = {
        code: SpanStatus.ERROR,
        description: error.message || 'Exception recorded'
      };
      this.addEvent('exception', {
        'exception.type': error.name,
        'exception.message': error.message,
        'exception.stacktrace': error.stack
      });
      this.setAttribute('error', true);
    }
    return this;
  }

  setStatus(code, description = '') {
    if (!this.ended) {
      this.status = { code, description };
    }
    return this;
  }

  end() {
    if (this.ended) return this;
    this.ended = true;
    this.endTime = Date.now();
    const endHr = TimeUtils.hrtimeNanoseconds();
    this.durationMs = Number(endHr - this.startHr) / 1e6;

    if (this.tracer) {
      this.tracer.onSpanEnded(this);
    }

    return this;
  }

  toJSON() {
    return {
      traceId: this.context.traceId,
      spanId: this.context.spanId,
      parentSpanId: this.context.parentSpanId,
      name: this.name,
      kind: this.kind,
      serviceName: this.serviceName,
      startTime: new Date(this.startTime).toISOString(),
      endTime: this.endTime ? new Date(this.endTime).toISOString() : null,
      durationMs: Math.round((this.durationMs || 0) * 100) / 100,
      status: this.status,
      attributes: this.attributes,
      events: this.events
    };
  }
}

module.exports = {
  Span,
  SpanKind,
  SpanStatus
};
