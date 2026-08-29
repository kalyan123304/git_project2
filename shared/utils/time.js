/**
 * NEXUSDIST High-Resolution Time and Date Utilities
 */

class TimeUtils {
  /**
   * Returns current high-resolution timestamp in nanoseconds
   */
  static hrtimeNanoseconds() {
    return process.hrtime.bigint();
  }

  /**
   * Starts a high-resolution execution timer and returns an end function that calculates elapsed ms
   */
  static startTimer() {
    const start = process.hrtime.bigint();
    return () => {
      const end = process.hrtime.bigint();
      const diffNs = end - start;
      return Number(diffNs) / 1e6; // Milliseconds with decimal precision
    };
  }

  /**
   * Asynchronous sleep delay
   */
  static sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Formats ISO 8601 string
   */
  static nowISO() {
    return new Date().toISOString();
  }

  /**
   * Formats duration in milliseconds into human-readable string (e.g. "12m 34s 500ms")
   */
  static formatDuration(ms) {
    if (ms < 1) return `${Math.round(ms * 1000)}µs`;
    if (ms < 1000) return `${Math.round(ms * 100) / 100}ms`;

    const seconds = Math.floor(ms / 1000);
    const remainingMs = Math.round(ms % 1000);
    if (seconds < 60) return `${seconds}s ${remainingMs}ms`;

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (minutes < 60) return `${minutes}m ${remainingSeconds}s`;

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m ${remainingSeconds}s`;
  }

  /**
   * Parses time interval string (e.g. "10s", "5m", "2h", "1d") to milliseconds
   */
  static parseInterval(intervalStr) {
    if (typeof intervalStr === 'number') return intervalStr;
    if (!intervalStr || typeof intervalStr !== 'string') return 0;

    const match = intervalStr.trim().match(/^(\d+)(ms|s|m|h|d)$/i);
    if (!match) return parseInt(intervalStr, 10) || 0;

    const value = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();

    switch (unit) {
      case 'ms': return value;
      case 's': return value * 1000;
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return value;
    }
  }

  /**
   * Checks if a given timestamp is older than maxAgeMs
   */
  static isExpired(timestamp, maxAgeMs) {
    const time = typeof timestamp === 'string' ? new Date(timestamp).getTime() : timestamp;
    return Date.now() - time > maxAgeMs;
  }
}

module.exports = TimeUtils;
