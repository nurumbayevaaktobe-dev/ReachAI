const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

/**
 * User Schema
 * Stores user account information, email accounts for sending, and usage statistics
 */
const userSchema = new mongoose.Schema({
  // Basic user information
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    validate: {
      validator: function(v) {
        return /^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/.test(v);
      },
      message: 'Please provide a valid email address'
    }
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters']
  },
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters']
  },
  company: {
    type: String,
    trim: true
  },

  // Multiple email accounts for rotation (to avoid Gmail 500/day limit)
  emailAccounts: [{
    email: {
      type: String,
      required: true
    },
    smtpHost: {
      type: String,
      default: 'smtp.gmail.com'
    },
    smtpPort: {
      type: Number,
      default: 587
    },
    smtpUser: {
      type: String,
      required: true
    },
    smtpPassword: {
      type: String,
      required: true
    },
    // Track daily sending to enforce Gmail limits
    dailySent: {
      type: Number,
      default: 0
    },
    lastReset: {
      type: Date,
      default: Date.now
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],

  // Subscription plan
  plan: {
    type: String,
    enum: ['free', 'pro', 'enterprise'],
    default: 'free'
  },

  // Usage tracking for free tier limits
  usageStats: {
    leadsThisMonth: {
      type: Number,
      default: 0
    },
    emailsThisMonth: {
      type: Number,
      default: 0
    },
    aiCreditsUsed: {
      type: Number,
      default: 0
    },
    lastMonthReset: {
      type: Date,
      default: Date.now
    }
  },

  // Account metadata
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastLogin: {
    type: Date
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

/**
 * Hash password before saving to database
 */
userSchema.pre('save', async function(next) {
  // Only hash if password is modified
  if (!this.isModified('password')) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

/**
 * Method to compare password for login
 * @param {string} candidatePassword - Password to compare
 * @returns {Promise<boolean>} - True if password matches
 */
userSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

/**
 * Method to check if user has available email quota
 * @returns {boolean} - True if user can send more emails
 */
userSchema.methods.hasEmailQuota = function() {
  // Free plan: max 50 leads per month
  if (this.plan === 'free' && this.usageStats.leadsThisMonth >= 50) {
    return false;
  }

  // Pro plan: max 500 leads per month
  if (this.plan === 'pro' && this.usageStats.leadsThisMonth >= 500) {
    return false;
  }

  return true;
};

/**
 * Method to reset monthly usage if needed
 */
userSchema.methods.resetMonthlyUsageIfNeeded = function() {
  const now = new Date();
  const lastReset = this.usageStats.lastMonthReset;

  // Reset if more than 30 days have passed
  const daysSinceReset = (now - lastReset) / (1000 * 60 * 60 * 24);

  if (daysSinceReset >= 30) {
    this.usageStats.leadsThisMonth = 0;
    this.usageStats.emailsThisMonth = 0;
    this.usageStats.aiCreditsUsed = 0;
    this.usageStats.lastMonthReset = now;
  }
};

/**
 * Remove sensitive data when converting to JSON
 */
userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;

  // Remove SMTP passwords from email accounts
  if (obj.emailAccounts) {
    obj.emailAccounts = obj.emailAccounts.map(acc => {
      const { smtpPassword, ...rest } = acc;
      return rest;
    });
  }

  return obj;
};

module.exports = mongoose.model('User', userSchema);
