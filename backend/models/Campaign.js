const mongoose = require('mongoose');

/**
 * Campaign Schema
 * Stores campaign configuration, ICP targeting, email sequences, and performance statistics
 */
const campaignSchema = new mongoose.Schema({
  // Reference to user who owns this campaign
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  // Basic campaign information
  name: {
    type: String,
    required: [true, 'Campaign name is required'],
    trim: true,
    minlength: [3, 'Campaign name must be at least 3 characters']
  },

  status: {
    type: String,
    enum: ['draft', 'active', 'paused', 'completed'],
    default: 'draft',
    index: true
  },

  // Ideal Customer Profile (ICP) targeting criteria
  icp: {
    jobTitles: [{
      type: String,
      trim: true
    }],
    industries: [{
      type: String,
      trim: true
    }],
    locations: [{
      type: String,
      trim: true
    }],
    companySizeMin: {
      type: Number,
      min: 1
    },
    companySizeMax: {
      type: Number,
      min: 1
    }
  },

  // Product/service description for AI personalization
  productDescription: {
    type: String,
    required: [true, 'Product description is required'],
    minlength: [50, 'Product description must be at least 50 characters']
  },

  // Target number of leads to find
  targetLeadCount: {
    type: Number,
    default: 50,
    min: [1, 'Must target at least 1 lead'],
    max: [1000, 'Maximum 1000 leads per campaign']
  },

  // Email sequence configuration
  emailSequence: [{
    step: {
      type: Number,
      required: true,
      min: 1
    },
    delayDays: {
      type: Number,
      required: true,
      min: 0,
      max: 30
    },
    template: {
      type: String,
      default: ''
    },
    subject: {
      type: String,
      default: ''
    }
  }],

  // Campaign settings
  settings: {
    // When to send emails
    sendingSchedule: {
      startHour: {
        type: Number,
        default: 9,
        min: 0,
        max: 23
      },
      endHour: {
        type: Number,
        default: 17,
        min: 0,
        max: 23
      },
      timezone: {
        type: String,
        default: 'Asia/Almaty'
      },
      daysOfWeek: [{
        type: Number,
        min: 0,
        max: 6
      }]
    },
    // Rate limiting
    emailsPerDay: {
      type: Number,
      default: 20,
      min: 1,
      max: 100
    },
    // AI settings
    aiTemperature: {
      type: Number,
      default: 0.8,
      min: 0,
      max: 1
    }
  },

  // Performance statistics
  stats: {
    leadsFound: {
      type: Number,
      default: 0
    },
    leadsEnriched: {
      type: Number,
      default: 0
    },
    emailsGenerated: {
      type: Number,
      default: 0
    },
    emailsSent: {
      type: Number,
      default: 0
    },
    emailsOpened: {
      type: Number,
      default: 0
    },
    emailsClicked: {
      type: Number,
      default: 0
    },
    emailsReplied: {
      type: Number,
      default: 0
    },
    meetingsBooked: {
      type: Number,
      default: 0
    },
    // Error tracking
    errors: {
      type: Number,
      default: 0
    }
  },

  // Campaign lifecycle timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  launchedAt: {
    type: Date
  },
  pausedAt: {
    type: Date
  },
  completedAt: {
    type: Date
  },

  // Last processing timestamp for background jobs
  lastProcessedAt: {
    type: Date
  }
}, {
  timestamps: true
});

/**
 * Index for efficient queries
 */
campaignSchema.index({ userId: 1, status: 1 });
campaignSchema.index({ status: 1, lastProcessedAt: 1 });

/**
 * Method to calculate conversion rates
 * @returns {Object} - Conversion metrics
 */
campaignSchema.methods.getConversionRates = function() {
  const { stats } = this;

  return {
    enrichmentRate: stats.leadsFound > 0
      ? ((stats.leadsEnriched / stats.leadsFound) * 100).toFixed(2)
      : 0,
    openRate: stats.emailsSent > 0
      ? ((stats.emailsOpened / stats.emailsSent) * 100).toFixed(2)
      : 0,
    clickRate: stats.emailsSent > 0
      ? ((stats.emailsClicked / stats.emailsSent) * 100).toFixed(2)
      : 0,
    replyRate: stats.emailsSent > 0
      ? ((stats.emailsReplied / stats.emailsSent) * 100).toFixed(2)
      : 0,
    meetingRate: stats.emailsSent > 0
      ? ((stats.meetingsBooked / stats.emailsSent) * 100).toFixed(2)
      : 0
  };
};

/**
 * Method to check if campaign should be active
 * @returns {boolean}
 */
campaignSchema.methods.shouldProcess = function() {
  // Don't process if not active
  if (this.status !== 'active') {
    return false;
  }

  // Don't process if target reached
  if (this.stats.leadsFound >= this.targetLeadCount) {
    return false;
  }

  return true;
};

/**
 * Method to build LinkedIn search query from ICP
 * @returns {string} - LinkedIn search query
 */
campaignSchema.methods.buildSearchQuery = function() {
  const { icp } = this;
  const parts = [];

  if (icp.jobTitles && icp.jobTitles.length > 0) {
    parts.push(`(${icp.jobTitles.join(' OR ')})`);
  }

  if (icp.industries && icp.industries.length > 0) {
    parts.push(`AND (${icp.industries.join(' OR ')})`);
  }

  if (icp.locations && icp.locations.length > 0) {
    parts.push(`AND (${icp.locations.join(' OR ')})`);
  }

  return parts.join(' ');
};

/**
 * Pre-save hook to update timestamps
 */
campaignSchema.pre('save', function(next) {
  // Set launchedAt when status changes to active
  if (this.isModified('status') && this.status === 'active' && !this.launchedAt) {
    this.launchedAt = new Date();
  }

  // Set pausedAt when status changes to paused
  if (this.isModified('status') && this.status === 'paused' && !this.pausedAt) {
    this.pausedAt = new Date();
  }

  // Set completedAt when status changes to completed
  if (this.isModified('status') && this.status === 'completed' && !this.completedAt) {
    this.completedAt = new Date();
  }

  next();
});

module.exports = mongoose.model('Campaign', campaignSchema);
