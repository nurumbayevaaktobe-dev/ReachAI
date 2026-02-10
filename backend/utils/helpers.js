/**
 * Helper Utility Functions
 * Common utility functions used across the application
 */

/**
 * Sleep for specified milliseconds
 * @param {number} ms - Milliseconds to sleep
 * @returns {Promise<void>}
 */
const sleep = (ms) => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

/**
 * Get random delay between min and max milliseconds
 * @param {number} min - Minimum milliseconds
 * @param {number} max - Maximum milliseconds
 * @returns {number} - Random delay in milliseconds
 */
const getRandomDelay = (min, max) => {
  return Math.floor(Math.random() * (max - min + 1)) + min;
};

/**
 * Extract domain from company name or URL
 * @param {string} company - Company name or URL
 * @returns {string|null} - Domain or null
 */
const extractDomain = (company) => {
  if (!company || typeof company !== 'string') {
    return null;
  }

  // If it's already a URL, extract domain
  if (company.includes('http://') || company.includes('https://')) {
    try {
      const url = new URL(company);
      return url.hostname.replace('www.', '');
    } catch (error) {
      return null;
    }
  }

  // Convert company name to domain
  // e.g., "Google Inc." -> "google.com"
  let domain = company.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Remove special characters
    .replace(/\s+/g, '')          // Remove spaces
    .replace(/inc|llc|ltd|corp|corporation|company|co/g, '') // Remove common suffixes
    .trim();

  if (domain.length === 0) {
    return null;
  }

  // Add .com if no extension
  if (!domain.includes('.')) {
    domain += '.com';
  }

  return domain;
};

/**
 * Generate email patterns from name and domain
 * @param {string} fullName - Full name
 * @param {string} domain - Email domain
 * @returns {Array<string>} - Array of possible email patterns
 */
const generateEmailPatterns = (fullName, domain) => {
  if (!fullName || !domain) {
    return [];
  }

  const parts = fullName.toLowerCase().trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.length > 1 ? parts[parts.length - 1] : '';

  const patterns = [];

  if (firstName && lastName) {
    patterns.push(`${firstName}.${lastName}@${domain}`);
    patterns.push(`${firstName}${lastName}@${domain}`);
    patterns.push(`${firstName}_${lastName}@${domain}`);
    patterns.push(`${firstName[0]}${lastName}@${domain}`);
    patterns.push(`${firstName}.${lastName[0]}@${domain}`);
    patterns.push(`${lastName}.${firstName}@${domain}`);
  } else if (firstName) {
    patterns.push(`${firstName}@${domain}`);
  }

  // Remove duplicates
  return [...new Set(patterns)];
};

/**
 * Replace personalization tokens in template
 * @param {string} template - Template string with tokens
 * @param {Object} lead - Lead object
 * @returns {string} - Template with replaced tokens
 */
const replacePersonalizationTokens = (template, lead) => {
  if (!template || !lead) {
    return template;
  }

  const firstName = lead.name ? lead.name.split(' ')[0] : '';
  const lastName = lead.name ? lead.name.split(' ').slice(1).join(' ') : '';

  return template
    .replace(/\{\{name\}\}/g, lead.name || '')
    .replace(/\{\{firstName\}\}/g, firstName)
    .replace(/\{\{lastName\}\}/g, lastName)
    .replace(/\{\{company\}\}/g, lead.company || '')
    .replace(/\{\{jobTitle\}\}/g, lead.jobTitle || '')
    .replace(/\{\{location\}\}/g, lead.location || '');
};

/**
 * Calculate percentage
 * @param {number} part - Part value
 * @param {number} total - Total value
 * @param {number} decimals - Number of decimal places
 * @returns {number} - Percentage
 */
const calculatePercentage = (part, total, decimals = 2) => {
  if (!total || total === 0) {
    return 0;
  }
  return parseFloat(((part / total) * 100).toFixed(decimals));
};

/**
 * Format number with commas
 * @param {number} num - Number to format
 * @returns {string} - Formatted number
 */
const formatNumber = (num) => {
  if (num === null || num === undefined) {
    return '0';
  }
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

/**
 * Truncate text to specified length
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @param {string} suffix - Suffix to add (default: '...')
 * @returns {string} - Truncated text
 */
const truncateText = (text, maxLength, suffix = '...') => {
  if (!text || text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength - suffix.length) + suffix;
};

/**
 * Check if time is within business hours
 * @param {Object} schedule - Schedule object with startHour, endHour
 * @param {Date} date - Date to check (default: now)
 * @returns {boolean} - True if within business hours
 */
const isWithinBusinessHours = (schedule, date = new Date()) => {
  const hour = date.getHours();
  const day = date.getDay(); // 0 = Sunday, 6 = Saturday

  // Check if day is in allowed days
  if (schedule.daysOfWeek && !schedule.daysOfWeek.includes(day)) {
    return false;
  }

  // Check if hour is within range
  if (hour < schedule.startHour || hour >= schedule.endHour) {
    return false;
  }

  return true;
};

/**
 * Calculate next follow-up date
 * @param {number} delayDays - Number of days to delay
 * @param {Date} fromDate - Start date (default: now)
 * @returns {Date} - Next follow-up date
 */
const calculateNextFollowUpDate = (delayDays, fromDate = new Date()) => {
  const nextDate = new Date(fromDate);
  nextDate.setDate(nextDate.getDate() + delayDays);
  return nextDate;
};

/**
 * Parse user agent string to extract device and browser info
 * @param {string} userAgent - User agent string
 * @returns {Object} - { device, browser }
 */
const parseUserAgent = (userAgent) => {
  if (!userAgent) {
    return { device: 'unknown', browser: 'unknown' };
  }

  let device = 'desktop';
  let browser = 'unknown';

  // Detect device
  if (/mobile/i.test(userAgent)) {
    device = 'mobile';
  } else if (/tablet|ipad/i.test(userAgent)) {
    device = 'tablet';
  }

  // Detect browser
  if (/chrome/i.test(userAgent) && !/edge|edg/i.test(userAgent)) {
    browser = 'chrome';
  } else if (/firefox/i.test(userAgent)) {
    browser = 'firefox';
  } else if (/safari/i.test(userAgent) && !/chrome/i.test(userAgent)) {
    browser = 'safari';
  } else if (/edge|edg/i.test(userAgent)) {
    browser = 'edge';
  } else if (/msie|trident/i.test(userAgent)) {
    browser = 'ie';
  }

  return { device, browser };
};

/**
 * Retry async function with exponential backoff
 * @param {Function} fn - Async function to retry
 * @param {number} maxRetries - Maximum retry attempts
 * @param {number} initialDelay - Initial delay in ms
 * @returns {Promise<any>} - Result of function
 */
const retryWithBackoff = async (fn, maxRetries = 3, initialDelay = 1000) => {
  let lastError;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      if (i < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, i);
        await sleep(delay);
      }
    }
  }

  throw lastError;
};

/**
 * Chunk array into smaller arrays
 * @param {Array} array - Array to chunk
 * @param {number} size - Chunk size
 * @returns {Array<Array>} - Array of chunks
 */
const chunkArray = (array, size) => {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
};

/**
 * Remove duplicates from array
 * @param {Array} array - Array with duplicates
 * @param {string} key - Key to use for comparison (for objects)
 * @returns {Array} - Array without duplicates
 */
const removeDuplicates = (array, key = null) => {
  if (!Array.isArray(array)) {
    return [];
  }

  if (key) {
    // For array of objects
    const seen = new Set();
    return array.filter(item => {
      const value = item[key];
      if (seen.has(value)) {
        return false;
      }
      seen.add(value);
      return true;
    });
  }

  // For primitive arrays
  return [...new Set(array)];
};

/**
 * Deep clone object
 * @param {Object} obj - Object to clone
 * @returns {Object} - Cloned object
 */
const deepClone = (obj) => {
  return JSON.parse(JSON.stringify(obj));
};

/**
 * Format date to ISO string without milliseconds
 * @param {Date} date - Date to format
 * @returns {string} - Formatted date string
 */
const formatDateISO = (date = new Date()) => {
  return date.toISOString().split('.')[0] + 'Z';
};

/**
 * Validate and normalize phone number
 * @param {string} phone - Phone number
 * @returns {string|null} - Normalized phone or null
 */
const normalizePhoneNumber = (phone) => {
  if (!phone) {
    return null;
  }

  // Remove all non-digit characters
  const digits = phone.replace(/\D/g, '');

  // Must have at least 10 digits
  if (digits.length < 10) {
    return null;
  }

  return digits;
};

module.exports = {
  sleep,
  getRandomDelay,
  extractDomain,
  generateEmailPatterns,
  replacePersonalizationTokens,
  calculatePercentage,
  formatNumber,
  truncateText,
  isWithinBusinessHours,
  calculateNextFollowUpDate,
  parseUserAgent,
  retryWithBackoff,
  chunkArray,
  removeDuplicates,
  deepClone,
  formatDateISO,
  normalizePhoneNumber
};
