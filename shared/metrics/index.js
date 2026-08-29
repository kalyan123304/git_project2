/**
 * NEXUSDIST - Enterprise Metrics Registry & Telemetry Engine
 * Implements Prometheus-style Counters, Gauges, Histograms, Summaries,
 * quantile estimations, label matching, and telemetry export.
 */

'use strict';

class MetricBase {
  constructor(name, help, labelNames = []) {
    this.name = name;
    this.help = help;
    this.labelNames = labelNames;
    this.values = new Map(); // labelKey -> value object
  }

  _getLabelKey(labels = {}) {
    if (this.labelNames.length === 0) return '__default__';
    return this.labelNames.map(name => `${name}="${labels[name] || ''}"`).join(',');
  }
}

class Counter extends MetricBase {
  constructor(name, help, labelNames = []) {
    super(name, help, labelNames);
  }

  inc(labels = {}, value = 1) {
    if (value < 0) {
      throw new Error(`Counter cannot be decremented. Received: ${value}`);
    }
    const key = this._getLabelKey(labels);
    const curr = this.values.get(key) || 0;
    this.values.set(key, curr + value);
  }

  get(labels = {}) {
    const key = this._getLabelKey(labels);
    return this.values.get(key) || 0;
  }

  reset() {
    this.values.clear();
  }

  collect() {
    const entries = [];
    for (const [key, val] of this.values.entries()) {
      entries.push({
        name: this.name,
        help: this.help,
        type: 'counter',
        labels: key === '__default__' ? {} : this._parseLabelKey(key),
        value: val
      });
    }
    return entries;
  }

  _parseLabelKey(key) {
    const obj = {};
    const parts = key.split(',');
    for (const p of parts) {
      const [k, v] = p.split('=');
      if (k && v) {
        obj[k] = v.replace(/"/g, '');
      }
    }
    return obj;
  }
}

class Gauge extends MetricBase {
  constructor(name, help, labelNames = []) {
    super(name, help, labelNames);
  }

  set(labels = {}, value = 0) {
    const key = this._getLabelKey(labels);
    this.values.set(key, Number(value) || 0);
  }

  inc(labels = {}, value = 1) {
    const key = this._getLabelKey(labels);
    const curr = this.values.get(key) || 0;
    this.values.set(key, curr + value);
  }

  dec(labels = {}, value = 1) {
    const key = this._getLabelKey(labels);
    const curr = this.values.get(key) || 0;
    this.values.set(key, curr - value);
  }

  setToCurrentTime(labels = {}) {
    this.set(labels, Date.now() / 1000);
  }

  get(labels = {}) {
    const key = this._getLabelKey(labels);
    return this.values.get(key) || 0;
  }

  collect() {
    const entries = [];
    for (const [key, val] of this.values.entries()) {
      entries.push({
        name: this.name,
        help: this.help,
        type: 'gauge',
        labels: key === '__default__' ? {} : this._parseLabelKey(key),
        value: val
      });
    }
    return entries;
  }

  _parseLabelKey(key) {
    const obj = {};
    const parts = key.split(',');
    for (const p of parts) {
      const [k, v] = p.split('=');
      if (k && v) {
        obj[k] = v.replace(/"/g, '');
      }
    }
    return obj;
  }
}

class Histogram extends MetricBase {
  constructor(name, help, labelNames = [], buckets = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]) {
    super(name, help, labelNames);
    this.buckets = [...buckets].sort((a, b) => a - b);
  }

  observe(labels = {}, value = 0) {
    const key = this._getLabelKey(labels);
    let record = this.values.get(key);
    if (!record) {
      record = {
        sum: 0,
        count: 0,
        bucketCounts: new Array(this.buckets.length).fill(0),
        samples: []
      };
      this.values.set(key, record);
    }

    record.sum += value;
    record.count += 1;
    record.samples.push(value);
    if (record.samples.length > 500) record.samples.shift();

    for (let i = 0; i < this.buckets.length; i++) {
      if (value <= this.buckets[i]) {
        record.bucketCounts[i] += 1;
      }
    }
  }

  startTimer(labels = {}) {
    const start = process.hrtime();
    return () => {
      const diff = process.hrtime(start);
      const seconds = diff[0] + diff[1] / 1e9;
      this.observe(labels, seconds);
      return seconds;
    };
  }

  collect() {
    const entries = [];
    for (const [key, record] of this.values.entries()) {
      const parsedLabels = key === '__default__' ? {} : this._parseLabelKey(key);
      entries.push({
        name: this.name,
        help: this.help,
        type: 'histogram',
        labels: parsedLabels,
        sum: record.sum,
        count: record.count,
        buckets: this.buckets.map((b, idx) => ({ le: b, count: record.bucketCounts[idx] })),
        p50: this._percentile(record.samples, 0.5),
        p90: this._percentile(record.samples, 0.9),
        p99: this._percentile(record.samples, 0.99)
      });
    }
    return entries;
  }

  _percentile(arr, p) {
    if (!arr || arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.floor(sorted.length * p);
    return sorted[Math.min(idx, sorted.length - 1)];
  }

  _parseLabelKey(key) {
    const obj = {};
    const parts = key.split(',');
    for (const p of parts) {
      const [k, v] = p.split('=');
      if (k && v) {
        obj[k] = v.replace(/"/g, '');
      }
    }
    return obj;
  }
}

class MetricsRegistry {
  constructor() {
    this.metrics = new Map();
  }

  register(metric) {
    if (this.metrics.has(metric.name)) {
      return this.metrics.get(metric.name);
    }
    this.metrics.set(metric.name, metric);
    return metric;
  }

  counter(name, help, labelNames = []) {
    if (this.metrics.has(name)) return this.metrics.get(name);
    const metric = new Counter(name, help, labelNames);
    this.metrics.set(name, metric);
    return metric;
  }

  gauge(name, help, labelNames = []) {
    if (this.metrics.has(name)) return this.metrics.get(name);
    const metric = new Gauge(name, help, labelNames);
    this.metrics.set(name, metric);
    return metric;
  }

  histogram(name, help, labelNames = [], buckets) {
    if (this.metrics.has(name)) return this.metrics.get(name);
    const metric = new Histogram(name, help, labelNames, buckets);
    this.metrics.set(name, metric);
    return metric;
  }

  collect() {
    const all = [];
    for (const metric of this.metrics.values()) {
      all.push(...metric.collect());
    }
    return all;
  }

  toPrometheusFormat() {
    let output = '';
    for (const metric of this.metrics.values()) {
      output += `# HELP ${metric.name} ${metric.help}\n`;
      output += `# TYPE ${metric.name} ${metric.constructor.name.toLowerCase()}\n`;

      const collected = metric.collect();
      for (const item of collected) {
        const labelStr = Object.entries(item.labels).map(([k, v]) => `${k}="${v}"`).join(',');
        const formattedLabels = labelStr ? `{${labelStr}}` : '';

        if (item.type === 'histogram') {
          for (const b of item.buckets) {
            const bLabels = Object.entries(Object.assign({}, item.labels, { le: b.le })).map(([k, v]) => `${k}="${v}"`).join(',');
            output += `${item.name}_bucket{${bLabels}} ${b.count}\n`;
          }
          output += `${item.name}_count${formattedLabels} ${item.count}\n`;
          output += `${item.name}_sum${formattedLabels} ${item.sum.toFixed(4)}\n`;
        } else {
          output += `${item.name}${formattedLabels} ${item.value}\n`;
        }
      }
      output += '\n';
    }
    return output;
  }

  resetAll() {
    for (const metric of this.metrics.values()) {
      if (typeof metric.reset === 'function') {
        metric.reset();
      }
    }
  }
}

const defaultRegistry = new MetricsRegistry();

module.exports = {
  Counter,
  Gauge,
  Histogram,
  MetricsRegistry,
  defaultRegistry
};
