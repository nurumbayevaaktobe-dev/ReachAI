/**
 * Application Constants
 * Centralized configuration values used across the backend
 */

module.exports = {
  // JWT Configuration
  JWT: {
    ACCESS_TOKEN_EXPIRY: '24h',
    REFRESH_TOKEN_EXPIRY: '7d',
    ALGORITHM: 'HS256'
  },

  // Rate Limiting
  RATE_LIMITS: {
    GENERAL_API: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100 // requests per window
    },
    AUTH: {
      windowMs: 15 * 60 * 1000,
      max: 5 // login attempts per window
    },
    EMAIL_SEND: {
      windowMs: 60 * 60 * 1000, // 1 hour
      max: 50 // emails per hour per user
    }
  },

  // Plan Limits
  PLAN_LIMITS: {
    free: {
      leadsPerMonth: 50,
      emailsPerDay: 20,
      campaignsActive: 1,
      emailAccounts: 1
    },
    pro: {
      leadsPerMonth: 500,
      emailsPerDay: 100,
      campaignsActive: 5,
      emailAccounts: 3
    },
    enterprise: {
      leadsPerMonth: 10000,
      emailsPerDay: 500,
      campaignsActive: 20,
      emailAccounts: 10
    }
  },

  // Email Configuration
  EMAIL: {
    GMAIL_DAILY_LIMIT: 500,
    DEFAULT_SMTP_HOST: 'smtp.gmail.com',
    DEFAULT_SMTP_PORT: 587,
    SEND_SCHEDULE: {
      START_HOUR: 9,  // 9 AM
      END_HOUR: 17,   // 5 PM
      DAYS_OF_WEEK: [1, 2, 3, 4, 5] // Monday to Friday
    },
    TRACKING_PIXEL_SIZE: '1x1',
    UNSUBSCRIBE_LINK: true
  },

  // LinkedIn Scraping
  LINKEDIN: {
    MAX_PROFILES_PER_SESSION: 50,
    PAUSE_EVERY_PROFILES: 20,
    PAUSE_DURATION_MIN: 5 * 60 * 1000, // 5 minutes
    PAUSE_DURATION_MAX: 10 * 60 * 1000, // 10 minutes
    ACTION_DELAY_MIN: 5000, // 5 seconds
    ACTION_DELAY_MAX: 15000, // 15 seconds
    SCROLL_DELAY: 2000,
    PAGE_LOAD_TIMEOUT: 30000
  },

  // AI Configuration (Groq)
  AI: {
    DEFAULT_MODEL: 'llama-3.1-70b-versatile',
    DEFAULT_TEMPERATURE: 0.8,
    MAX_TOKENS: 500,
    EMAIL_GENERATION_TIMEOUT: 30000, // 30 seconds
    RETRY_ATTEMPTS: 3,
    RETRY_DELAY: 1000
  },

  // Lead Status Flow
  LEAD_STATUS: {
    NEW: 'new',
    ENRICHING: 'enriching',
    ENRICHED: 'enriched',
    GENERATING: 'generating',
    READY: 'ready',
    CONTACTED: 'contacted',
    OPENED: 'opened',
    CLICKED: 'clicked',
    REPLIED: 'replied',
    MEETING_BOOKED: 'meeting_booked',
    QUALIFIED: 'qualified',
    DISQUALIFIED: 'disqualified',
    BOUNCED: 'bounced',
    UNSUBSCRIBED: 'unsubscribed'
  },

  // Campaign Status
  CAMPAIGN_STATUS: {
    DRAFT: 'draft',
    ACTIVE: 'active',
    PAUSED: 'paused',
    COMPLETED: 'completed'
  },

  // Background Jobs
  JOBS: {
    CAMPAIGN_WORKER: {
      NAME: 'campaign-worker',
      CRON: '*/30 * * * *', // Every 30 minutes
      CONCURRENCY: 1
    },
    EMAIL_SCHEDULER: {
      NAME: 'email-scheduler',
      CRON: '0 * * * *', // Every hour
      CONCURRENCY: 2
    },
    LEAD_ENRICHER: {
      NAME: 'lead-enricher',
      BATCH_SIZE: 10,
      DELAY: 5000 // 5 seconds between batches
    },
    RETRY: {
      ATTEMPTS: 3,
      BACKOFF: 'exponential',
      DELAY: 5000
    }
  },

  // Engagement Scoring
  ENGAGEMENT_POINTS: {
    EMAIL_OPEN: 10,
    LINK_CLICK: 25,
    REPLY: 50,
    MEETING_BOOKED: 100
  },

  // Validation Rules
  VALIDATION: {
    PASSWORD_MIN_LENGTH: 8,
    PASSWORD_PATTERN: /^(?=.*[A-Z])(?=.*\d)/,
    CAMPAIGN_NAME_MIN: 3,
    CAMPAIGN_NAME_MAX: 100,
    PRODUCT_DESCRIPTION_MIN: 50,
    PRODUCT_DESCRIPTION_MAX: 2000,
    EMAIL_BODY_MAX: 5000
  },

  // Website Scraping
  SCRAPING: {
    TIMEOUT: 10000, // 10 seconds
    MAX_REDIRECTS: 3,
    USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  },

  // Email Pattern Testing
  EMAIL_PATTERNS: [
    '{first}.{last}@{domain}',
    '{first}@{domain}',
    '{first}{last}@{domain}',
    '{first}_{last}@{domain}',
    '{f}{last}@{domain}',
    '{first}.{l}@{domain}'
  ],

  // Pagination
  PAGINATION: {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100
  },

  // Timezones
  DEFAULT_TIMEZONE: 'Asia/Almaty',

  // Error Messages
  ERRORS: {
    UNAUTHORIZED: 'Unauthorized access',
    FORBIDDEN: 'Access forbidden',
    NOT_FOUND: 'Resource not found',
    BAD_REQUEST: 'Invalid request',
    INTERNAL_SERVER: 'Internal server error',
    RATE_LIMIT: 'Too many requests, please try again later',
    QUOTA_EXCEEDED: 'Quota limit exceeded',
    INVALID_CREDENTIALS: 'Invalid email or password',
    EMAIL_EXISTS: 'Email already registered',
    CAMPAIGN_NOT_FOUND: 'Campaign not found',
    LEAD_NOT_FOUND: 'Lead not found'
  },

  // Success Messages
  SUCCESS: {
    REGISTERED: 'Account created successfully',
    LOGGED_IN: 'Logged in successfully',
    LOGGED_OUT: 'Logged out successfully',
    CAMPAIGN_CREATED: 'Campaign created successfully',
    CAMPAIGN_UPDATED: 'Campaign updated successfully',
    CAMPAIGN_DELETED: 'Campaign deleted successfully',
    EMAIL_SENT: 'Email sent successfully',
    SETTINGS_UPDATED: 'Settings updated successfully'
  },

  // HTTP Status Codes
  HTTP_STATUS: {
    OK: 200,
    CREATED: 201,
    NO_CONTENT: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_SERVER: 500
  },

  // CORS Configuration
  CORS: {
    ALLOWED_ORIGINS: [
      'http://localhost:3000',
      'http://localhost:3001',
      'https://outreachai.vercel.app'
    ],
    CREDENTIALS: true
  }
};
