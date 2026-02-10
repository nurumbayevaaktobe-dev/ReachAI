const validator = require('validator');
const { VALIDATION } = require('../config/constants');

/**
 * Input Validation Utilities
 * Provides validation functions for user inputs
 */

/**
 * Validate email address
 * @param {string} email - Email to validate
 * @returns {Object} - { isValid, error }
 */
const validateEmail = (email) => {
  if (!email || typeof email !== 'string') {
    return { isValid: false, error: 'Email is required' };
  }

  const trimmedEmail = email.trim();

  if (!validator.isEmail(trimmedEmail)) {
    return { isValid: false, error: 'Invalid email format' };
  }

  return { isValid: true, email: trimmedEmail.toLowerCase() };
};

/**
 * Validate password strength
 * @param {string} password - Password to validate
 * @returns {Object} - { isValid, error }
 */
const validatePassword = (password) => {
  if (!password || typeof password !== 'string') {
    return { isValid: false, error: 'Password is required' };
  }

  if (password.length < VALIDATION.PASSWORD_MIN_LENGTH) {
    return {
      isValid: false,
      error: `Password must be at least ${VALIDATION.PASSWORD_MIN_LENGTH} characters`
    };
  }

  if (!VALIDATION.PASSWORD_PATTERN.test(password)) {
    return {
      isValid: false,
      error: 'Password must contain at least one uppercase letter and one number'
    };
  }

  return { isValid: true };
};

/**
 * Validate campaign name
 * @param {string} name - Campaign name
 * @returns {Object} - { isValid, error }
 */
const validateCampaignName = (name) => {
  if (!name || typeof name !== 'string') {
    return { isValid: false, error: 'Campaign name is required' };
  }

  const trimmedName = name.trim();

  if (trimmedName.length < VALIDATION.CAMPAIGN_NAME_MIN) {
    return {
      isValid: false,
      error: `Campaign name must be at least ${VALIDATION.CAMPAIGN_NAME_MIN} characters`
    };
  }

  if (trimmedName.length > VALIDATION.CAMPAIGN_NAME_MAX) {
    return {
      isValid: false,
      error: `Campaign name must not exceed ${VALIDATION.CAMPAIGN_NAME_MAX} characters`
    };
  }

  return { isValid: true, name: trimmedName };
};

/**
 * Validate product description
 * @param {string} description - Product description
 * @returns {Object} - { isValid, error }
 */
const validateProductDescription = (description) => {
  if (!description || typeof description !== 'string') {
    return { isValid: false, error: 'Product description is required' };
  }

  const trimmedDesc = description.trim();

  if (trimmedDesc.length < VALIDATION.PRODUCT_DESCRIPTION_MIN) {
    return {
      isValid: false,
      error: `Product description must be at least ${VALIDATION.PRODUCT_DESCRIPTION_MIN} characters`
    };
  }

  if (trimmedDesc.length > VALIDATION.PRODUCT_DESCRIPTION_MAX) {
    return {
      isValid: false,
      error: `Product description must not exceed ${VALIDATION.PRODUCT_DESCRIPTION_MAX} characters`
    };
  }

  return { isValid: true, description: trimmedDesc };
};

/**
 * Validate ICP (Ideal Customer Profile) data
 * @param {Object} icp - ICP object
 * @returns {Object} - { isValid, error }
 */
const validateICP = (icp) => {
  if (!icp || typeof icp !== 'object') {
    return { isValid: false, error: 'ICP data is required' };
  }

  // At least one targeting criterion is required
  if (!icp.jobTitles || !Array.isArray(icp.jobTitles) || icp.jobTitles.length === 0) {
    if (!icp.industries || !Array.isArray(icp.industries) || icp.industries.length === 0) {
      if (!icp.locations || !Array.isArray(icp.locations) || icp.locations.length === 0) {
        return {
          isValid: false,
          error: 'At least one targeting criterion (job title, industry, or location) is required'
        };
      }
    }
  }

  // Validate company size range if provided
  if (icp.companySizeMin && icp.companySizeMax) {
    if (icp.companySizeMin > icp.companySizeMax) {
      return {
        isValid: false,
        error: 'Minimum company size cannot be greater than maximum'
      };
    }
  }

  return { isValid: true };
};

/**
 * Validate email sequence
 * @param {Array} sequence - Email sequence array
 * @returns {Object} - { isValid, error }
 */
const validateEmailSequence = (sequence) => {
  if (!sequence || !Array.isArray(sequence)) {
    return { isValid: false, error: 'Email sequence is required' };
  }

  if (sequence.length === 0) {
    return { isValid: false, error: 'Email sequence cannot be empty' };
  }

  if (sequence.length > 5) {
    return { isValid: false, error: 'Email sequence cannot have more than 5 steps' };
  }

  // Validate each step
  for (let i = 0; i < sequence.length; i++) {
    const step = sequence[i];

    if (!step.step || typeof step.step !== 'number') {
      return { isValid: false, error: `Step ${i + 1}: Step number is required` };
    }

    if (step.step !== i + 1) {
      return { isValid: false, error: `Step ${i + 1}: Step number must be ${i + 1}` };
    }

    if (step.delayDays === undefined || typeof step.delayDays !== 'number') {
      return { isValid: false, error: `Step ${i + 1}: Delay days is required` };
    }

    if (step.delayDays < 0 || step.delayDays > 30) {
      return { isValid: false, error: `Step ${i + 1}: Delay must be between 0 and 30 days` };
    }
  }

  return { isValid: true };
};

/**
 * Validate URL
 * @param {string} url - URL to validate
 * @returns {Object} - { isValid, error }
 */
const validateURL = (url) => {
  if (!url || typeof url !== 'string') {
    return { isValid: false, error: 'URL is required' };
  }

  if (!validator.isURL(url, { require_protocol: false })) {
    return { isValid: false, error: 'Invalid URL format' };
  }

  return { isValid: true };
};

/**
 * Validate MongoDB ObjectId
 * @param {string} id - ObjectId to validate
 * @returns {boolean}
 */
const validateObjectId = (id) => {
  if (!id || typeof id !== 'string') {
    return false;
  }
  return validator.isMongoId(id);
};

/**
 * Sanitize HTML to prevent XSS
 * @param {string} html - HTML string to sanitize
 * @returns {string} - Sanitized HTML
 */
const sanitizeHTML = (html) => {
  if (!html || typeof html !== 'string') {
    return '';
  }

  // Basic XSS prevention: remove script tags and event handlers
  let sanitized = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  sanitized = sanitized.replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
  sanitized = sanitized.replace(/on\w+\s*=\s*[^\s>]*/gi, '');

  return sanitized;
};

/**
 * Validate pagination parameters
 * @param {number} page - Page number
 * @param {number} limit - Items per page
 * @returns {Object} - { isValid, page, limit, error }
 */
const validatePagination = (page, limit) => {
  const { PAGINATION } = require('../config/constants');

  let validPage = parseInt(page) || PAGINATION.DEFAULT_PAGE;
  let validLimit = parseInt(limit) || PAGINATION.DEFAULT_LIMIT;

  if (validPage < 1) {
    validPage = 1;
  }

  if (validLimit < 1) {
    validLimit = PAGINATION.DEFAULT_LIMIT;
  }

  if (validLimit > PAGINATION.MAX_LIMIT) {
    validLimit = PAGINATION.MAX_LIMIT;
  }

  return {
    isValid: true,
    page: validPage,
    limit: validLimit
  };
};

/**
 * Validate SMTP configuration
 * @param {Object} smtpConfig - SMTP configuration
 * @returns {Object} - { isValid, error }
 */
const validateSMTPConfig = (smtpConfig) => {
  if (!smtpConfig || typeof smtpConfig !== 'object') {
    return { isValid: false, error: 'SMTP configuration is required' };
  }

  const { email, smtpHost, smtpPort, smtpUser, smtpPassword } = smtpConfig;

  // Validate email
  const emailValidation = validateEmail(email);
  if (!emailValidation.isValid) {
    return emailValidation;
  }

  // Validate SMTP host
  if (!smtpHost || typeof smtpHost !== 'string') {
    return { isValid: false, error: 'SMTP host is required' };
  }

  // Validate SMTP port
  if (!smtpPort || typeof smtpPort !== 'number' || smtpPort < 1 || smtpPort > 65535) {
    return { isValid: false, error: 'Valid SMTP port is required (1-65535)' };
  }

  // Validate SMTP user
  if (!smtpUser || typeof smtpUser !== 'string') {
    return { isValid: false, error: 'SMTP user is required' };
  }

  // Validate SMTP password
  if (!smtpPassword || typeof smtpPassword !== 'string') {
    return { isValid: false, error: 'SMTP password is required' };
  }

  return { isValid: true };
};

module.exports = {
  validateEmail,
  validatePassword,
  validateCampaignName,
  validateProductDescription,
  validateICP,
  validateEmailSequence,
  validateURL,
  validateObjectId,
  sanitizeHTML,
  validatePagination,
  validateSMTPConfig
};
