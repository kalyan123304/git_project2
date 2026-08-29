/**
 * NEXUSDIST - Distributed Cron Expression Parser & Next Execution Calculator
 * Evaluates standard 5-field cron syntax (minute, hour, day-of-month, month, day-of-week)
 * with support for lists (1,2,5), ranges (1-5), wildcards (*), and steps (* / 5).
 */

'use strict';

class CronField {
  constructor(raw, min, max) {
    this.raw = raw;
    this.min = min;
    this.max = max;
    this.allowedValues = this._parse(raw);
  }

  _parse(raw) {
    const values = new Set();
    const parts = raw.split(',');

    for (const part of parts) {
      if (part === '*') {
        for (let i = this.min; i <= this.max; i++) values.add(i);
      } else if (part.includes('/')) {
        const [range, stepStr] = part.split('/');
        const step = parseInt(stepStr, 10) || 1;
        let start = this.min;
        let end = this.max;

        if (range !== '*') {
          if (range.includes('-')) {
            const [s, e] = range.split('-').map(Number);
            start = s;
            end = e;
          } else {
            start = parseInt(range, 10);
          }
        }

        for (let i = start; i <= end; i += step) {
          values.add(i);
        }
      } else if (part.includes('-')) {
        const [start, end] = part.split('-').map(Number);
        for (let i = start; i <= end; i++) {
          values.add(i);
        }
      } else {
        const val = parseInt(part, 10);
        if (!isNaN(val) && val >= this.min && val <= this.max) {
          values.add(val);
        }
      }
    }

    return values;
  }

  matches(value) {
    return this.allowedValues.has(value);
  }
}

class CronParser {
  constructor(expression) {
    this.expression = expression.trim();
    const fields = this.expression.split(/\s+/);
    if (fields.length !== 5) {
      throw new Error(`Invalid cron expression '${expression}'. Expected 5 fields.`);
    }

    this.minute = new CronField(fields[0], 0, 59);
    this.hour = new CronField(fields[1], 0, 23);
    this.dayOfMonth = new CronField(fields[2], 1, 31);
    this.month = new CronField(fields[3], 1, 12);
    this.dayOfWeek = new CronField(fields[4], 0, 6); // 0 = Sunday
  }

  /**
   * Check if a specific Date matches the cron schedule
   */
  matchesDate(date = new Date()) {
    return this.minute.matches(date.getMinutes()) &&
           this.hour.matches(date.getHours()) &&
           this.dayOfMonth.matches(date.getDate()) &&
           this.month.matches(date.getMonth() + 1) &&
           this.dayOfWeek.matches(date.getDay());
  }

  /**
   * Calculate next execution timestamp after fromDate
   */
  getNextExecution(fromDate = new Date()) {
    const next = new Date(fromDate.getTime() + 60000); // Start next minute
    next.setSeconds(0);
    next.setMilliseconds(0);

    const maxIterations = 60 * 24 * 366; // Look up to 1 year ahead
    for (let i = 0; i < maxIterations; i++) {
      if (this.matchesDate(next)) {
        return next;
      }
      next.setTime(next.getTime() + 60000);
    }

    return null;
  }
}

module.exports = CronParser;
