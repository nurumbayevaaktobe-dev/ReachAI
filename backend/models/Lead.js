const mongoose = require('mongoose');

/**
 * Lead Schema
 * Stores individual lead information, enrichment data, email history, and engagement tracking
 */
const leadSchema = new mongoose.Schema({
  // Reference to campaign this lead belongs to
  campaignId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Campaign',
    required: true,
    index: true
  },

  // Basic lead information (from LinkedIn scraping)
  name: {
    type: String,
    required: [true, 'Lead name is required'],
    trim: true
  },

  jobTitle: {
    type: String,
    trim: true
  },

  company: {
    type: String,
    trim: true
  },

  location: {
    type: String,
    trim: true
  },

  linkedInUrl: {
    type: String,
    trim: true,
    unique: true,
    sparse: true
  },

  // Contact information (from email finding)
  email: {
    type: String,
    trim: true,
    lowercase: true,
    index: true
  },

  emailVerified: {
    type: Boolean,
    default: false
  },

  phone: {
    type: String,
    trim: true
  },

  // Enriched data from website scraping
  enrichedData: {
    companyWebsite: String,
    companyDescription: String,
    companySize: String,
    companyIndustry: String,
    technologies: [String],
    recentNews: [String],
    socialLinks: {
      twitter: String,
      facebook: String,
      linkedin: String
    },
    enrichedAt: Date
  },

  // AI-generated email content
  generatedEmail: {
    subject: String,
    body: String,
    generatedAt: Date,
    aiModel: {
      type: String,
      default: 'llama-3.1-70b-versatile'
    }
  },

  // Email history and sequence tracking
  emails: [{
    sequenceStep: {
      type: Number,
      default: 1
    },
    subject: String,
    body: String,
    sent: {
      type: Boolean,
      default: false
    },
    sentAt: Date,
    sentFrom: String,
    opened: {
      type: Boolean,
      default: false
    },
    openedAt: Date,
    clicked: {
      type: Boolean,
      default: false
    },
    clickedAt: Date,
    replied: {
      type: Boolean,
      default: false
    },
    repliedAt: Date,
    bounced: {
      type: Boolean,
      default: false
    },
    bouncedAt: Date,
    error: String
  }],

  // Lead status in the outreach process
  status: {
    type: String,
    enum: [
      'new',              // Just found
      'enriching',        // Getting data
      'enriched',         // Data gathered
      'generating',       // Creating email
      'ready',            // Ready to send
      'contacted',        // Email sent
      'opened',           // Email opened
      'clicked',          // Link clicked
      'replied',          // Responded
      'meeting_booked',   // Meeting scheduled
      'qualified',        // Sales qualified
      'disqualified',     // Not a fit
      'bounced',          // Email bounced
      'unsubscribed'      // Opted out
    ],
    default: 'new',
    index: true
  },

  // Engagement tracking
  engagement: {
    emailOpenCount: {
      type: Number,
      default: 0
    },
    linkClickCount: {
      type: Number,
      default: 0
    },
    lastEngagementAt: Date,
    engagementScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    }
  },

  // Lead source
  source: {
    type: String,
    enum: ['linkedin', 'manual', 'import', 'referral'],
    default: 'linkedin'
  },

  // Notes and tags
  notes: [{
    content: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],

  tags: [{
    type: String,
    trim: true
  }],

  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },

  lastContactedAt: Date,

  nextFollowUpAt: Date
}, {
  timestamps: true
});

/**
 * Indexes for efficient queries
 */
leadSchema.index({ campaignId: 1, status: 1 });
leadSchema.index({ email: 1 });
leadSchema.index({ status: 1, nextFollowUpAt: 1 });
leadSchema.index({ campaignId: 1, 'emails.sent': 1 });

/**
 * Method to calculate engagement score based on actions
 * Opens: 10 points, Clicks: 25 points, Replies: 50 points
 */
leadSchema.methods.updateEngagementScore = function() {
  let score = 0;

  // Points for opens
  score += this.engagement.emailOpenCount * 10;

  // Points for clicks
  score += this.engagement.linkClickCount * 25;

  // Points for reply
  const hasReplied = this.emails.some(e => e.replied);
  if (hasReplied) {
    score += 50;
  }

  // Cap at 100
  this.engagement.engagementScore = Math.min(score, 100);
};

/**
 * Method to check if lead is ready for next follow-up
 * @returns {boolean}
 */
leadSchema.methods.isReadyForFollowUp = function() {
  if (!this.nextFollowUpAt) {
    return false;
  }

  return new Date() >= this.nextFollowUpAt;
};

/**
 * Method to get latest email status
 * @returns {Object|null}
 */
leadSchema.methods.getLatestEmail = function() {
  if (!this.emails || this.emails.length === 0) {
    return null;
  }

  return this.emails[this.emails.length - 1];
};

/**
 * Method to mark email as opened
 */
leadSchema.methods.markEmailOpened = async function() {
  const latestEmail = this.getLatestEmail();

  if (latestEmail && !latestEmail.opened) {
    latestEmail.opened = true;
    latestEmail.openedAt = new Date();

    this.engagement.emailOpenCount++;
    this.engagement.lastEngagementAt = new Date();

    if (this.status === 'contacted') {
      this.status = 'opened';
    }

    this.updateEngagementScore();
    await this.save();
  }
};

/**
 * Method to mark email as clicked
 */
leadSchema.methods.markEmailClicked = async function() {
  const latestEmail = this.getLatestEmail();

  if (latestEmail && !latestEmail.clicked) {
    latestEmail.clicked = true;
    latestEmail.clickedAt = new Date();

    this.engagement.linkClickCount++;
    this.engagement.lastEngagementAt = new Date();

    if (this.status === 'opened' || this.status === 'contacted') {
      this.status = 'clicked';
    }

    this.updateEngagementScore();
    await this.save();
  }
};

/**
 * Virtual field for first name
 */
leadSchema.virtual('firstName').get(function() {
  return this.name ? this.name.split(' ')[0] : '';
});

/**
 * Virtual field for last name
 */
leadSchema.virtual('lastName').get(function() {
  const parts = this.name ? this.name.split(' ') : [];
  return parts.length > 1 ? parts[parts.length - 1] : '';
});

module.exports = mongoose.model('Lead', leadSchema);
