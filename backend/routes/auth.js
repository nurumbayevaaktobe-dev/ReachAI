const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { generateAccessToken, generateRefreshToken, authenticateToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, badRequestError, unauthorizedError } = require('../middleware/errorHandler');
const { validateEmail, validatePassword } = require('../utils/validators');
const { HTTP_STATUS, SUCCESS, ERRORS } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * Authentication Routes
 * Handles user registration, login, logout, and token refresh
 */

/**
 * @route   POST /api/auth/register
 * @desc    Register new user
 * @access  Public
 */
router.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const { email, password, name, company } = req.body;

  // Validate email
  const emailValidation = validateEmail(email);
  if (!emailValidation.isValid) {
    throw badRequestError(emailValidation.error);
  }

  // Validate password
  const passwordValidation = validatePassword(password);
  if (!passwordValidation.isValid) {
    throw badRequestError(passwordValidation.error);
  }

  // Validate name
  if (!name || name.trim().length < 2) {
    throw badRequestError('Name must be at least 2 characters');
  }

  // Check if user already exists
  const existingUser = await User.findOne({ email: emailValidation.email });
  if (existingUser) {
    throw badRequestError(ERRORS.EMAIL_EXISTS);
  }

  // Create user
  const user = await User.create({
    email: emailValidation.email,
    password,
    name: name.trim(),
    company: company?.trim() || ''
  });

  // Generate tokens
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  logger.logSecurity('user_registered', {
    userId: user._id,
    email: user.email
  });

  res.status(HTTP_STATUS.CREATED).json({
    message: SUCCESS.REGISTERED,
    token: accessToken,
    refreshToken,
    user: {
      id: user._id,
      email: user.email,
      name: user.name,
      company: user.company,
      plan: user.plan
    }
  });
}));

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Validate email
  const emailValidation = validateEmail(email);
  if (!emailValidation.isValid) {
    throw badRequestError(emailValidation.error);
  }

  // Find user
  const user = await User.findOne({ email: emailValidation.email });
  if (!user) {
    throw unauthorizedError(ERRORS.INVALID_CREDENTIALS);
  }

  // Check password
  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    logger.logSecurity('failed_login', {
      email: emailValidation.email,
      ip: req.ip
    });
    throw unauthorizedError(ERRORS.INVALID_CREDENTIALS);
  }

  // Update last login
  user.lastLogin = new Date();
  await user.save();

  // Generate tokens
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  logger.logSecurity('user_logged_in', {
    userId: user._id,
    email: user.email
  });

  res.json({
    message: SUCCESS.LOGGED_IN,
    token: accessToken,
    refreshToken,
    user: {
      id: user._id,
      email: user.email,
      name: user.name,
      company: user.company,
      plan: user.plan,
      usageStats: user.usageStats
    }
  });
}));

/**
 * @route   POST /api/auth/refresh
 * @desc    Refresh access token
 * @access  Public
 */
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw badRequestError('Refresh token is required');
  }

  const jwt = require('jsonwebtoken');
  const JWT_SECRET = process.env.JWT_SECRET;

  try {
    const decoded = jwt.verify(refreshToken, JWT_SECRET);

    if (decoded.type !== 'refresh') {
      throw unauthorizedError('Invalid token type');
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      throw unauthorizedError('User not found');
    }

    const newAccessToken = generateAccessToken(user);

    res.json({
      token: newAccessToken
    });

  } catch (error) {
    throw unauthorizedError('Invalid or expired refresh token');
  }
}));

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post('/logout', authenticateToken, asyncHandler(async (req, res) => {
  logger.logSecurity('user_logged_out', {
    userId: req.user._id,
    email: req.user.email
  });

  res.json({
    message: SUCCESS.LOGGED_OUT
  });
}));

/**
 * @route   GET /api/auth/me
 * @desc    Get current user
 * @access  Private
 */
router.get('/me', authenticateToken, asyncHandler(async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      email: req.user.email,
      name: req.user.name,
      company: req.user.company,
      plan: req.user.plan,
      usageStats: req.user.usageStats,
      emailAccounts: req.user.emailAccounts.map(acc => ({
        email: acc.email,
        dailySent: acc.dailySent,
        isActive: acc.isActive
      }))
    }
  });
}));

/**
 * @route   PUT /api/auth/profile
 * @desc    Update user profile
 * @access  Private
 */
router.put('/profile', authenticateToken, asyncHandler(async (req, res) => {
  const { name, company } = req.body;

  if (name && name.trim().length >= 2) {
    req.user.name = name.trim();
  }

  if (company !== undefined) {
    req.user.company = company.trim();
  }

  await req.user.save();

  res.json({
    message: SUCCESS.SETTINGS_UPDATED,
    user: {
      id: req.user._id,
      email: req.user.email,
      name: req.user.name,
      company: req.user.company
    }
  });
}));

/**
 * @route   POST /api/auth/email-account
 * @desc    Add email account for sending
 * @access  Private
 */
router.post('/email-account', authenticateToken, asyncHandler(async (req, res) => {
  const { email, smtpHost, smtpPort, smtpUser, smtpPassword } = req.body;

  const { validateSMTPConfig } = require('../utils/validators');
  const validation = validateSMTPConfig({
    email,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPassword
  });

  if (!validation.isValid) {
    throw badRequestError(validation.error);
  }

  // Test connection
  const EmailSender = require('../services/emailSender');
  const testResult = await EmailSender.testConnection({
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPassword
  });

  if (!testResult.success) {
    throw badRequestError(`SMTP connection failed: ${testResult.error}`);
  }

  // Add to user's email accounts
  req.user.emailAccounts.push({
    email,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPassword,
    isActive: true
  });

  await req.user.save();

  res.status(HTTP_STATUS.CREATED).json({
    message: 'Email account added successfully',
    account: {
      email,
      smtpHost,
      smtpPort
    }
  });
}));

module.exports = router;
