const { HTTP_STATUS, ERRORS } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * Global Error Handling Middleware
 * Catches and formats all errors in the application
 */

/**
 * Handle 404 Not Found errors
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  error.statusCode = HTTP_STATUS.NOT_FOUND;
  next(error);
};

/**
 * Global error handler
 * @param {Error} err - Error object
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const errorHandler = (err, req, res, next) => {
  // Log error
  logger.error('Error occurred:', {
    message: err.message,
    stack: err.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userId: req.user?._id
  });

  // Determine status code
  let statusCode = err.statusCode || res.statusCode || HTTP_STATUS.INTERNAL_SERVER;

  // Ensure we don't send 200 for errors
  if (statusCode === 200) {
    statusCode = HTTP_STATUS.INTERNAL_SERVER;
  }

  // Prepare error response
  const errorResponse = {
    error: err.name || ERRORS.INTERNAL_SERVER,
    message: err.message || 'An unexpected error occurred'
  };

  // Add stack trace in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.stack = err.stack;
    errorResponse.details = err.details;
  }

  // Handle specific error types
  if (err.name === 'ValidationError') {
    // Mongoose validation error
    statusCode = HTTP_STATUS.BAD_REQUEST;
    errorResponse.error = 'ValidationError';

    if (err.errors) {
      errorResponse.fields = Object.keys(err.errors).reduce((acc, key) => {
        acc[key] = err.errors[key].message;
        return acc;
      }, {});
    }
  } else if (err.name === 'CastError') {
    // Mongoose cast error (invalid ObjectId)
    statusCode = HTTP_STATUS.BAD_REQUEST;
    errorResponse.error = 'InvalidId';
    errorResponse.message = 'Invalid ID format';
  } else if (err.code === 11000) {
    // MongoDB duplicate key error
    statusCode = HTTP_STATUS.CONFLICT;
    errorResponse.error = 'DuplicateError';
    errorResponse.message = 'Resource already exists';

    // Extract field name from error
    const field = Object.keys(err.keyPattern || {})[0];
    if (field) {
      errorResponse.field = field;
      errorResponse.message = `${field} already exists`;
    }
  } else if (err.name === 'JsonWebTokenError') {
    // JWT error
    statusCode = HTTP_STATUS.UNAUTHORIZED;
    errorResponse.error = 'AuthenticationError';
    errorResponse.message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    // JWT expired
    statusCode = HTTP_STATUS.UNAUTHORIZED;
    errorResponse.error = 'TokenExpired';
    errorResponse.message = 'Token has expired';
  } else if (err.name === 'MulterError') {
    // File upload error
    statusCode = HTTP_STATUS.BAD_REQUEST;
    errorResponse.error = 'FileUploadError';

    if (err.code === 'LIMIT_FILE_SIZE') {
      errorResponse.message = 'File size too large';
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      errorResponse.message = 'Too many files';
    } else {
      errorResponse.message = err.message;
    }
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
};

/**
 * Async handler wrapper
 * Wraps async route handlers to catch errors
 * @param {Function} fn - Async function to wrap
 * @returns {Function} Wrapped function
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Create custom error
 * @param {string} message - Error message
 * @param {number} statusCode - HTTP status code
 * @param {Object} details - Additional error details
 * @returns {Error} Error object
 */
const createError = (message, statusCode = HTTP_STATUS.INTERNAL_SERVER, details = null) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (details) {
    error.details = details;
  }
  return error;
};

/**
 * Validation error helper
 * @param {string} message - Error message
 * @param {Object} fields - Field-specific errors
 * @returns {Error} Error object
 */
const validationError = (message = 'Validation failed', fields = {}) => {
  const error = new Error(message);
  error.statusCode = HTTP_STATUS.BAD_REQUEST;
  error.name = 'ValidationError';
  error.errors = Object.keys(fields).reduce((acc, key) => {
    acc[key] = { message: fields[key] };
    return acc;
  }, {});
  return error;
};

/**
 * Unauthorized error helper
 * @param {string} message - Error message
 * @returns {Error} Error object
 */
const unauthorizedError = (message = ERRORS.UNAUTHORIZED) => {
  return createError(message, HTTP_STATUS.UNAUTHORIZED);
};

/**
 * Forbidden error helper
 * @param {string} message - Error message
 * @returns {Error} Error object
 */
const forbiddenError = (message = ERRORS.FORBIDDEN) => {
  return createError(message, HTTP_STATUS.FORBIDDEN);
};

/**
 * Not found error helper
 * @param {string} message - Error message
 * @returns {Error} Error object
 */
const notFoundError = (message = ERRORS.NOT_FOUND) => {
  return createError(message, HTTP_STATUS.NOT_FOUND);
};

/**
 * Bad request error helper
 * @param {string} message - Error message
 * @returns {Error} Error object
 */
const badRequestError = (message = ERRORS.BAD_REQUEST) => {
  return createError(message, HTTP_STATUS.BAD_REQUEST);
};

module.exports = {
  notFound,
  errorHandler,
  asyncHandler,
  createError,
  validationError,
  unauthorizedError,
  forbiddenError,
  notFoundError,
  badRequestError
};
