/**
 * NEXUSDIST Database Query Engine & Plan Optimizer
 * Executes complex MongoDB-style query filters, projections, and aggregation pipelines
 */

class QueryEngine {
  static matches(doc, query) {
    if (!query || Object.keys(query).length === 0) return true;

    for (const [key, condition] of Object.entries(query)) {
      if (key === '$or') {
        const matchesAny = condition.some(subQuery => this.matches(doc, subQuery));
        if (!matchesAny) return false;
        continue;
      }

      if (key === '$and') {
        const matchesAll = condition.every(subQuery => this.matches(doc, subQuery));
        if (!matchesAll) return false;
        continue;
      }

      const docValue = this._getNestedValue(doc, key);

      if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
        for (const [op, target] of Object.entries(condition)) {
          if (!this._evaluateOperator(op, docValue, target)) {
            return false;
          }
        }
      } else if (docValue !== condition) {
        return false;
      }
    }

    return true;
  }

  static _evaluateOperator(op, actual, expected) {
    switch (op) {
      case '$eq': return actual === expected;
      case '$ne': return actual !== expected;
      case '$gt': return actual > expected;
      case '$gte': return actual >= expected;
      case '$lt': return actual < expected;
      case '$lte': return actual <= expected;
      case '$in': return Array.isArray(expected) && expected.includes(actual);
      case '$nin': return Array.isArray(expected) && !expected.includes(actual);
      case '$regex': return new RegExp(expected, 'i').test(String(actual));
      case '$exists': return expected ? (actual !== undefined && actual !== null) : (actual === undefined || actual === null);
      default: return actual === expected;
    }
  }

  static _getNestedValue(obj, path) {
    if (!obj) return undefined;
    const parts = path.split('.');
    let curr = obj;
    for (const part of parts) {
      if (curr === null || curr === undefined) return undefined;
      curr = curr[part];
    }
    return curr;
  }

  static project(doc, fields = {}) {
    if (!fields || Object.keys(fields).length === 0) return doc;
    const result = {};
    const include = Object.values(fields)[0] === 1 || Object.values(fields)[0] === true;

    if (include) {
      for (const key of Object.keys(fields)) {
        if (doc[key] !== undefined) result[key] = doc[key];
      }
    } else {
      for (const key of Object.keys(doc)) {
        if (!fields[key]) result[key] = doc[key];
      }
    }

    return result;
  }
}

module.exports = QueryEngine;
