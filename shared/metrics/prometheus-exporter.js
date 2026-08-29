/**
 * NEXUSDIST Prometheus Exposition Formatter
 * Serializes metrics registry into standard Prometheus exposition text format
 */

'use strict';

class PrometheusExporter {
  /**
   * Format metrics registry into standard Prometheus text format
   * @param {Object} registry - MetricsRegistry or list of metrics
   * @returns {string} Prometheus formatted metrics string
   */
  static format(registry) {
    const lines = [];
    const metrics = typeof registry.getMetrics === 'function' ? registry.getMetrics() : registry;

    if (Array.isArray(metrics)) {
      for (const m of metrics) {
        if (m.help) lines.push(`# HELP ${m.name} ${m.help}`);
        if (m.type) lines.push(`# TYPE ${m.name} ${m.type}`);

        const labelStr = m.labels && Object.keys(m.labels).length > 0
          ? '{' + Object.entries(m.labels).map(([k, v]) => `${k}="${v}"`).join(',') + '}'
          : '';

        lines.push(`${m.name}${labelStr} ${m.value}`);
      }
    } else if (typeof metrics === 'object' && metrics !== null) {
      for (const [key, value] of Object.entries(metrics)) {
        const sanitizedKey = key.replace(/[^a-zA-Z0-9_]/g, '_');
        if (typeof value === 'number') {
          lines.push(`# TYPE ${sanitizedKey} gauge`);
          lines.push(`${sanitizedKey} ${value}`);
        } else if (typeof value === 'object' && value !== null) {
          for (const [subKey, subVal] of Object.entries(value)) {
            if (typeof subVal === 'number') {
              lines.push(`${sanitizedKey}{sub="${subKey}"} ${subVal}`);
            }
          }
        }
      }
    }

    return lines.join('\n') + '\n';
  }
}

module.exports = PrometheusExporter;
