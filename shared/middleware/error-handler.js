/**
 * NEXUSDIST Standardized Error Handling Middleware
 */

const { AppError } = require('../constants/errors');
const { getLogger } = require('../utils/logger');

function createErrorHandler(serviceName) {
  const logger = getLogger(serviceName);

  return (err, req, res, next) => {
    logger.error(`Error in ${req.method} ${req.path}: ${err.message}`, err);

    if (res.headersSent) {
      return next(err);
    }

    if (err instanceof AppError) {
      return res.error(err.message, err.statusCode, err.code, err.details);
    }

    const statusCode = err.statusCode || err.status || 500;
    const errorCode = err.code || 'ERR_INTERNAL';
    const message = process.env.NODE_ENV === 'production' && statusCode === 500
      ? 'An unexpected internal error occurred'
      : err.message || 'Internal Server Error';

    res.error(message, statusCode, errorCode);
  };
}

module.exports = createErrorHandler;
