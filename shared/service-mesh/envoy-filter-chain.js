/**
 * NEXUSDIST - Envoy-Style Modular Filter Chain
 * Provides composable pre-request, post-request, and error interception filters
 * for rate limiting, payload sanitization, header mutation, and access logging.
 */

'use strict';

class FilterChain {
  constructor(name = 'default-filter-chain') {
    this.name = name;
    this.filters = []; // Array of async (context, next) => void
  }

  use(filterFn) {
    if (typeof filterFn !== 'function') {
      throw new Error('Filter must be a function');
    }
    this.filters.push(filterFn);
    return this;
  }

  /**
   * Execute filter pipeline (Koa / Onion model)
   */
  async execute(context) {
    let index = -1;

    const dispatch = async (i) => {
      if (i <= index) {
        throw new Error('next() called multiple times in filter chain');
      }
      index = i;

      const fn = this.filters[i];
      if (!fn) return;

      await fn(context, () => dispatch(i + 1));
    };

    await dispatch(0);
    return context;
  }
}

module.exports = FilterChain;
