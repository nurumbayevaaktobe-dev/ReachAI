const jwt = require('jsonwebtoken');
const { HTTP_STATUS, ERRORS } = require('../config/constants');
const logger = require('../utils/logger');
const User = require('../models/User');

/**
 * Authentication Middleware
 * Verifies JWT tokens and attaches user to request object
 */

/**
 * Authenticate JWT token from Authorization header
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const authenticateToken = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      logger.logSecurity('missing_token', {
        ip: req.ip,
        path: req.path
      });

      return res.status(HTTP_STATUS.UNAUTHORIZED).json({
        error: ERRORS.UNAUTHORIZED,
        message: 'Access token is required'
      });
    }

    // Verify token
    const JWT_SECRET = process.env.JWT_SECRET;

    if (!JWT_SECRET) {
      logger.error('JWT_SECRET is not configured');
      return res.status(HTTP_STATUS.INTERNAL_SERVER).json({
        error: ERRORS.INTERNAL_SERVER
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    // Get user from database
    const user = await User.findById(decoded.userId).select('-password');

    if (!user) {
      logger.logSecurity('user_not_found', {
        userId: decoded.userId,
        ip: req.ip
      });

      return res.status(HTTP_STATUS.UNAUTHORIZED).json({
        error: ERRORS.UNAUTHORIZED,
        message: 'User not found'
      });
    }

    if (!user.isActive) {
      logger.logSecurity('inactive_user_access', {
        userId: user._id,
        email: user.email,
        ip: req.ip
      });

      return res.status(HTTP_STATUS.FORBIDDEN).json({
        error: ERRORS.FORBIDDEN,
        message: 'Account is inactive'
      });
    }

    // Reset monthly usage if needed
    user.resetMonthlyUsageIfNeeded();
    if (user.isModified()) {
      await user.save();
    }

    // Attach user to request
    req.user = user;
    req.userId = user._id;

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      logger.logSecurity('invalid_token', {
        error: error.message,
        ip: req.ip,
        path: req.path
      });

      return res.status(HTTP_STATUS.UNAUTHORIZED).json({
        error: ERRORS.UNAUTHORIZED,
        message: 'Invalid token'
      });
    }

    if (error.name === 'TokenExpiredError') {
      logger.logSecurity('expired_token', {
        ip: req.ip,
        path: req.path
      });

      return res.status(HTTP_STATUS.UNAUTHORIZED).json({
        error: ERRORS.UNAUTHORIZED,
        message: 'Token expired'
      });
    }

    logger.error('Authentication error:', error);
    return res.status(HTTP_STATUS.INTERNAL_SERVER).json({
      error: ERRORS.INTERNAL_SERVER
    });
  }
};

/**
 * Optional authentication - doesn't fail if no token
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return next();
    }

    const JWT_SECRET = process.env.JWT_SECRET;
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = await User.findById(decoded.userId).select('-password');

    if (user && user.isActive) {
      req.user = user;
      req.userId = user._id;
    }

    next();
  } catch (error) {
    // Silently fail for optional auth
    next();
  }
};

/**
 * Check if user has required plan
 * @param {Array<string>} allowedPlans - Array of allowed plans
 * @returns {Function} Middleware function
 */
const requirePlan = (allowedPlans = ['free', 'pro', 'enterprise']) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(HTTP_STATUS.UNAUTHORIZED).json({
        error: ERRORS.UNAUTHORIZED
      });
    }

    if (!allowedPlans.includes(req.user.plan)) {
      logger.logSecurity('plan_restriction', {
        userId: req.user._id,
        userPlan: req.user.plan,
        requiredPlans: allowedPlans,
        path: req.path
      });

      return res.status(HTTP_STATUS.FORBIDDEN).json({
        error: ERRORS.FORBIDDEN,
        message: `This feature requires one of the following plans: ${allowedPlans.join(', ')}`
      });
    }

    next();
  };
};

/**
 * Check if user has available quota
 * @param {string} quotaType - Type of quota to check (leads, emails)
 * @returns {Function} Middleware function
 */
const checkQuota = (quotaType) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(HTTP_STATUS.UNAUTHORIZED).json({
        error: ERRORS.UNAUTHORIZED
      });
    }

    const { PLAN_LIMITS } = require('../config/constants');
    const userPlan = req.user.plan;
    const limits = PLAN_LIMITS[userPlan];

    let hasQuota = true;
    let message = '';

    if (quotaType === 'leads') {
      if (req.user.usageStats.leadsThisMonth >= limits.leadsPerMonth) {
        hasQuota = false;
        message = `Monthly lead limit reached (${limits.leadsPerMonth}). Upgrade your plan to continue.`;
      }
    } else if (quotaType === 'emails') {
      if (req.user.usageStats.emailsThisMonth >= limits.emailsPerDay * 30) {
        hasQuota = false;
        message = 'Monthly email limit reached. Upgrade your plan to continue.';
      }
    }

    if (!hasQuota) {
      logger.logSecurity('quota_exceeded', {
        userId: req.user._id,
        quotaType,
        plan: userPlan,
        usage: req.user.usageStats
      });

      return res.status(HTTP_STATUS.FORBIDDEN).json({
        error: ERRORS.QUOTA_EXCEEDED,
        message
      });
    }

    next();
  };
};

/**
 * Generate JWT access token
 * @param {Object} user - User object
 * @returns {string} JWT token
 */
const generateAccessToken = (user) => {
  const { JWT } = require('../config/constants');
  const JWT_SECRET = process.env.JWT_SECRET;

  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign(
    {
      userId: user._id,
      email: user.email
    },
    JWT_SECRET,
    {
      expiresIn: JWT.ACCESS_TOKEN_EXPIRY,
      algorithm: JWT.ALGORITHM
    }
  );
};

/**
 * Generate JWT refresh token
 * @param {Object} user - User object
 * @returns {string} JWT refresh token
 */
const generateRefreshToken = (user) => {
  const { JWT } = require('../config/constants');
  const JWT_SECRET = process.env.JWT_SECRET;

  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign(
    {
      userId: user._id,
      type: 'refresh'
    },
    JWT_SECRET,
    {
      expiresIn: JWT.REFRESH_TOKEN_EXPIRY,
      algorithm: JWT.ALGORITHM
    }
  );
};

module.exports = {
  authenticateToken,
  optionalAuth,
  requirePlan,
  checkQuota,
  generateAccessToken,
  generateRefreshToken
};
