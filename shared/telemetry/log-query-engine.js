/**
 * NEXUSDIST - Structured Log Query Expression Parser & Evaluator
 * Evaluates queries like:
 * `level:ERROR AND service:task-service AND "timeout" AND durationMs > 500`
 */

'use strict';

class LogQueryEngine {
  /**
   * Parse query string into AST filters
   */
  static parseQuery(queryString) {
    if (!queryString || typeof queryString !== 'string') {
      return { terms: [], filters: [], conditions: [] };
    }

    const tokens = queryString.trim().split(/\s+/);
    const filters = {};
    const textTerms = [];
    const comparisons = [];

    for (const token of tokens) {
      if (token.includes(':')) {
        const [field, val] = token.split(':');
        filters[field.trim()] = val.trim();
      } else if (token.includes('>') || token.includes('<') || token.includes('=')) {
        comparisons.push(token);
      } else if (token.toUpperCase() !== 'AND' && token.toUpperCase() !== 'OR') {
        textTerms.push(token.replace(/['"]/g, ''));
      }
    }

    return { filters, textTerms, comparisons };
  }

  /**
   * Evaluate if a log entry satisfies a query expression
   */
  static evaluate(logEntry, queryString) {
    const { filters, textTerms, comparisons } = this.parseQuery(queryString);

    // Check key:value filters
    for (const [key, val] of Object.entries(filters)) {
      if (key === 'level' && logEntry.level.toUpperCase() !== val.toUpperCase()) return false;
      if (key === 'service' && logEntry.service !== val) return false;
      if (key === 'traceId' && logEntry.traceId !== val) return false;
      if (logEntry.context && logEntry.context[key] !== undefined && String(logEntry.context[key]) !== val) return false;
    }

    // Check text search terms
    for (const term of textTerms) {
      const termLower = term.toLowerCase();
      const inMsg = logEntry.message.toLowerCase().includes(termLower);
      const inCtx = JSON.stringify(logEntry.context || {}).toLowerCase().includes(termLower);
      if (!inMsg && !inCtx) return false;
    }

    // Check comparisons (e.g. durationMs>500)
    for (const comp of comparisons) {
      if (comp.includes('>')) {
        const [f, v] = comp.split('>');
        const actual = logEntry.context ? logEntry.context[f] : undefined;
        if (actual === undefined || actual <= parseFloat(v)) return false;
      } else if (comp.includes('<')) {
        const [f, v] = comp.split('<');
        const actual = logEntry.context ? logEntry.context[f] : undefined;
        if (actual === undefined || actual >= parseFloat(v)) return false;
      }
    }

    return true;
  }
}

module.exports = LogQueryEngine;
