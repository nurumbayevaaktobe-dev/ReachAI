const rateLimit = require('express-rate-limit');
const { RATE_LIMITS, HTTP_STATUS, ERRORS } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * Rate Limiting Middleware
 * Prevents abuse by limiting requests per IP address
 */

/**
 * General API rate limiter
 * Applies to all API routes
 */
const apiLimiter = rateLimit({
  windowMs: RATE_LIMITS.GENERAL_API.windowMs,
  max: RATE_LIMITS.GENERAL_API.max,
  message: {
    error: ERRORS.RATE_LIMIT,
    message: 'Too many requests from this IP, please try again later.',
    retryAfter: Math.ceil(RATE_LIMITS.GENERAL_API.windowMs / 1000) // seconds
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.logSecurity('rate_limit_exceeded', {
      ip: req.ip,
      path: req.path,
      limit: RATE_LIMITS.GENERAL_API.max
    });

    res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
      error: ERRORS.RATE_LIMIT,
      message: 'Too many requests from this IP, please try again later.',
      retryAfter: Math.ceil(RATE_LIMITS.GENERAL_API.windowMs / 1000)
    });
  },
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === '/health' || req.path === '/api/health';
  }
});

/**
 * Authentication rate limiter
 * Stricter limits for login/register endpoints
 */
const authLimiter = rateLimit({
  windowMs: RATE_LIMITS.AUTH.windowMs,
  max: RATE_LIMITS.AUTH.max,
  message: {
    error: ERRORS.RATE_LIMIT,
    message: 'Too many authentication attempts, please try again later.',
    retryAfter: Math.ceil(RATE_LIMITS.AUTH.windowMs / 1000)
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  skipFailedRequests: false,
  handler: (req, res) => {
    logger.logSecurity('auth_rate_limit_exceeded', {
      ip: req.ip,
      path: req.path,
      body: { email: req.body?.email },
      limit: RATE_LIMITS.AUTH.max
    });

    res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
      error: ERRORS.RATE_LIMIT,
      message: 'Too many authentication attempts from this IP. Please try again in 15 minutes.',
      retryAfter: Math.ceil(RATE_LIMITS.AUTH.windowMs / 1000)
    });
  }
});

/**
 * Email sending rate limiter
 * Prevents spam and abuse of email sending
 */
const emailLimiter = rateLimit({
  windowMs: RATE_LIMITS.EMAIL_SEND.windowMs,
  max: RATE_LIMITS.EMAIL_SEND.max,
  message: {
    error: ERRORS.RATE_LIMIT,
    message: 'Email sending limit reached. Please try again later.',
    retryAfter: Math.ceil(RATE_LIMITS.EMAIL_SEND.windowMs / 1000)
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use user ID if authenticated, otherwise IP
    return req.user?._id?.toString() || req.ip;
  },
  handler: (req, res) => {
    logger.logSecurity('email_rate_limit_exceeded', {
      userId: req.user?._id,
      ip: req.ip,
      limit: RATE_LIMITS.EMAIL_SEND.max
    });

    res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
      error: ERRORS.RATE_LIMIT,
      message: 'Email sending limit reached. Please try again in an hour.',
      retryAfter: Math.ceil(RATE_LIMITS.EMAIL_SEND.windowMs / 1000)
    });
  }
});

/**
 * Create custom rate limiter
 * @param {Object} options - Rate limiter options
 * @returns {Function} Rate limiter middleware
 */
const createRateLimiter = (options = {}) => {
  const defaults = {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    message: {
      error: ERRORS.RATE_LIMIT,
      message: 'Too many requests, please try again later.'
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      logger.logSecurity('custom_rate_limit_exceeded', {
        ip: req.ip,
        path: req.path,
        limit: options.max
      });

      res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
        error: ERRORS.RATE_LIMIT,
        message: options.message?.message || 'Too many requests, please try again later.'
      });
    }
  };

  return rateLimit({ ...defaults, ...options });
};

module.exports = {
  apiLimiter,
  authLimiter,
  emailLimiter,
  createRateLimiter
};
