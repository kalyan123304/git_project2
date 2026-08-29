/**
 * NEXUSDIST Resilience - Timeout and Fallback Utilities
 */

class TimeoutUtils {
  /**
   * Wraps an async promise/action with a strict timeout
   */
  static withTimeout(promiseOrAction, timeoutMs, customErrorMessage = null) {
    let timerId = null;

    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        const error = new Error(customErrorMessage || `Operation timed out after ${timeoutMs}ms`);
        error.code = 'ERR_TIMEOUT';
        error.timeoutMs = timeoutMs;
        reject(error);
      }, timeoutMs);
    });

    const actionPromise = typeof promiseOrAction === 'function' ? promiseOrAction() : promiseOrAction;

    return Promise.race([actionPromise, timeoutPromise]).finally(() => {
      if (timerId) clearTimeout(timerId);
    });
  }
}

class FallbackUtils {
  /**
   * Wraps an action with a fallback handler if execution fails
   */
  static async withFallback(action, fallbackHandler, shouldFallback = () => true) {
    try {
      return await action();
    } catch (err) {
      if (shouldFallback(err)) {
        if (typeof fallbackHandler === 'function') {
          return await fallbackHandler(err);
        }
        return fallbackHandler;
      }
      throw err;
    }
  }
}

module.exports = {
  TimeoutUtils,
  FallbackUtils
};
