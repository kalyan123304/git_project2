/**
 * NEXUSDIST High-Performance Structured Logger
 * Emits structured JSON, formats terminal logs with ANSI colors, and integrates with the EventBus
 */

const { LogLevels, LogLevelWeights } = require('../constants/alert-severity');

const ANSI_COLORS = {
  RESET: '\x1b[0m',
  BRIGHT: '\x1b[1m',
  DIM: '\x1b[2m',
  CYAN: '\x1b[36m',
  GREEN: '\x1b[32m',
  YELLOW: '\x1b[33m',
  RED: '\x1b[31m',
  MAGENTA: '\x1b[35m',
  BLUE: '\x1b[34m',
  GRAY: '\x1b[90m'
};

const LEVEL_COLORS = {
  [LogLevels.DEBUG]: ANSI_COLORS.GRAY,
  [LogLevels.INFO]: ANSI_COLORS.GREEN,
  [LogLevels.WARN]: ANSI_COLORS.YELLOW,
  [LogLevels.ERROR]: ANSI_COLORS.RED,
  [LogLevels.CRITICAL]: ANSI_COLORS.MAGENTA
};

class Logger {
  constructor(serviceName = 'system', options = {}) {
    this.serviceName = serviceName;
    this.minLevel = options.minLevel || process.env.LOG_LEVEL || LogLevels.DEBUG;
    this.isJson = options.json || process.env.LOG_FORMAT === 'json';
    this.listeners = [];
    this.context = options.context || {};
  }

  setContext(key, value) {
    this.context[key] = value;
  }

  child(childContext = {}) {
    const childLogger = new Logger(this.serviceName, {
      minLevel: this.minLevel,
      json: this.isJson,
      context: { ...this.context, ...childContext }
    });
    childLogger.listeners = this.listeners;
    return childLogger;
  }

  onLog(callback) {
    if (typeof callback === 'function') {
      this.listeners.push(callback);
    }
  }

  _shouldLog(level) {
    const currentWeight = LogLevelWeights[this.minLevel] || 10;
    const targetWeight = LogLevelWeights[level] || 10;
    return targetWeight >= currentWeight;
  }

  _log(level, message, meta = {}) {
    if (!this._shouldLog(level)) return;

    const timestamp = new Date().toISOString();
    const traceId = meta.traceId || this.context.traceId || null;
    const spanId = meta.spanId || this.context.spanId || null;
    const requestId = meta.requestId || this.context.requestId || null;

    const logEntry = {
      timestamp,
      level,
      service: this.serviceName,
      message: typeof message === 'object' ? JSON.stringify(message) : message,
      traceId,
      spanId,
      requestId,
      ...this.context,
      ...meta
    };

    // Notify registered log subscribers
    for (let i = 0; i < this.listeners.length; i++) {
      try {
        this.listeners[i](logEntry);
      } catch {
        // Ignore subscriber errors to prevent log cascades
      }
    }

    if (this.isJson) {
      process.stdout.write(JSON.stringify(logEntry) + '\n');
    } else {
      const color = LEVEL_COLORS[level] || ANSI_COLORS.RESET;
      const levelFormatted = `${color}[${level.padEnd(8)}]${ANSI_COLORS.RESET}`;
      const serviceFormatted = `${ANSI_COLORS.CYAN}[${this.serviceName}]${ANSI_COLORS.RESET}`;
      const traceFormatted = traceId ? `${ANSI_COLORS.DIM}(trace:${traceId.slice(0, 8)})${ANSI_COLORS.RESET}` : '';
      const metaFormatted = Object.keys(meta).length > 0 ? ` ${ANSI_COLORS.DIM}${JSON.stringify(meta)}${ANSI_COLORS.RESET}` : '';

      const output = `${ANSI_COLORS.DIM}${timestamp}${ANSI_COLORS.RESET} ${levelFormatted} ${serviceFormatted} ${traceFormatted} ${message}${metaFormatted}\n`;
      if (level === LogLevels.ERROR || level === LogLevels.CRITICAL) {
        process.stderr.write(output);
      } else {
        process.stdout.write(output);
      }
    }
  }

  debug(message, meta) {
    this._log(LogLevels.DEBUG, message, meta);
  }

  info(message, meta) {
    this._log(LogLevels.INFO, message, meta);
  }

  warn(message, meta) {
    this._log(LogLevels.WARN, message, meta);
  }

  error(message, errorOrMeta) {
    let meta = {};
    if (errorOrMeta instanceof Error) {
      meta = {
        errorName: errorOrMeta.name,
        errorMessage: errorOrMeta.message,
        stack: errorOrMeta.stack,
        details: errorOrMeta.details || null
      };
    } else if (typeof errorOrMeta === 'object') {
      meta = errorOrMeta;
    }
    this._log(LogLevels.ERROR, message, meta);
  }

  critical(message, errorOrMeta) {
    let meta = {};
    if (errorOrMeta instanceof Error) {
      meta = {
        errorName: errorOrMeta.name,
        errorMessage: errorOrMeta.message,
        stack: errorOrMeta.stack,
        details: errorOrMeta.details || null
      };
    } else if (typeof errorOrMeta === 'object') {
      meta = errorOrMeta;
    }
    this._log(LogLevels.CRITICAL, message, meta);
  }
}

// Global logger cache by service
const loggerInstances = new Map();

function getLogger(serviceName = 'system', options = {}) {
  if (!loggerInstances.has(serviceName)) {
    loggerInstances.set(serviceName, new Logger(serviceName, options));
  }
  return loggerInstances.get(serviceName);
}

module.exports = {
  Logger,
  getLogger,
  LogLevels
};
