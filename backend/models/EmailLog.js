const mongoose = require('mongoose');

/**
 * Email Log Schema
 * Tracks all email sending attempts, delivery status, and tracking events
 * Useful for debugging, analytics, and compliance
 */
const emailLogSchema = new mongoose.Schema({
  // References
  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lead',
    required: true,
    index: true
  },

  campaignId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Campaign',
    required: true,
    index: true
  },

  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },

  // Email details
  from: {
    type: String,
    required: true,
    trim: true
  },

  to: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },

  subject: {
    type: String,
    required: true
  },

  body: {
    type: String,
    required: true
  },

  // Sequence information
  sequenceStep: {
    type: Number,
    default: 1
  },

  // Delivery status
  status: {
    type: String,
    enum: ['pending', 'sent', 'delivered', 'opened', 'clicked', 'replied', 'bounced', 'failed'],
    default: 'pending',
    index: true
  },

  // Email provider details
  messageId: {
    type: String,
    index: true
  },

  provider: {
    type: String,
    default: 'gmail'
  },

  // Tracking events
  events: [{
    type: {
      type: String,
      enum: ['sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'unsubscribed']
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    data: mongoose.Schema.Types.Mixed
  }],

  // Tracking counts
  openCount: {
    type: Number,
    default: 0
  },

  clickCount: {
    type: Number,
    default: 0
  },

  // Error information
  error: {
    message: String,
    code: String,
    timestamp: Date
  },

  // Bounce information
  bounceType: {
    type: String,
    enum: ['soft', 'hard', 'complaint']
  },

  bounceReason: String,

  // Timestamps
  sentAt: {
    type: Date,
    index: true
  },

  deliveredAt: Date,

  firstOpenedAt: Date,

  lastOpenedAt: Date,

  firstClickedAt: Date,

  lastClickedAt: Date,

  repliedAt: Date,

  bouncedAt: Date,

  // Reply information
  replyReceived: {
    type: Boolean,
    default: false
  },

  replyContent: String,

  // A/B testing (for future enhancement)
  variant: {
    type: String,
    default: 'default'
  },

  // Metadata
  metadata: {
    userAgent: String,
    ipAddress: String,
    device: String,
    browser: String
  },

  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: true
});

/**
 * Indexes for efficient queries
 */
emailLogSchema.index({ campaignId: 1, status: 1 });
emailLogSchema.index({ leadId: 1, sentAt: -1 });
emailLogSchema.index({ status: 1, sentAt: -1 });
emailLogSchema.index({ to: 1, sentAt: -1 });

/**
 * Method to record an event
 * @param {string} eventType - Type of event (opened, clicked, etc.)
 * @param {Object} data - Additional event data
 */
emailLogSchema.methods.recordEvent = async function(eventType, data = {}) {
  // Add event to events array
  this.events.push({
    type: eventType,
    timestamp: new Date(),
    data
  });

  // Update status and timestamps
  const now = new Date();

  switch(eventType) {
    case 'opened':
      this.openCount++;
      if (!this.firstOpenedAt) {
        this.firstOpenedAt = now;
      }
      this.lastOpenedAt = now;
      if (this.status === 'sent' || this.status === 'delivered') {
        this.status = 'opened';
      }
      break;

    case 'clicked':
      this.clickCount++;
      if (!this.firstClickedAt) {
        this.firstClickedAt = now;
      }
      this.lastClickedAt = now;
      if (this.status !== 'replied') {
        this.status = 'clicked';
      }
      break;

    case 'delivered':
      this.deliveredAt = now;
      if (this.status === 'sent') {
        this.status = 'delivered';
      }
      break;

    case 'bounced':
      this.bouncedAt = now;
      this.status = 'bounced';
      if (data.type) {
        this.bounceType = data.type;
      }
      if (data.reason) {
        this.bounceReason = data.reason;
      }
      break;

    case 'replied':
      this.repliedAt = now;
      this.replyReceived = true;
      this.status = 'replied';
      if (data.content) {
        this.replyContent = data.content;
      }
      break;
  }

  // Save metadata if provided
  if (data.userAgent || data.ipAddress) {
    this.metadata = {
      userAgent: data.userAgent || this.metadata?.userAgent,
      ipAddress: data.ipAddress || this.metadata?.ipAddress,
      device: data.device || this.metadata?.device,
      browser: data.browser || this.metadata?.browser
    };
  }

  await this.save();
};

/**
 * Static method to get email statistics for a campaign
 * @param {ObjectId} campaignId - Campaign ID
 * @returns {Promise<Object>} - Statistics object
 */
emailLogSchema.statics.getCampaignStats = async function(campaignId) {
  const stats = await this.aggregate([
    { $match: { campaignId: mongoose.Types.ObjectId(campaignId) } },
    {
      $group: {
        _id: null,
        totalSent: { $sum: 1 },
        totalOpened: {
          $sum: { $cond: [{ $gte: ['$openCount', 1] }, 1, 0] }
        },
        totalClicked: {
          $sum: { $cond: [{ $gte: ['$clickCount', 1] }, 1, 0] }
        },
        totalReplied: {
          $sum: { $cond: ['$replyReceived', 1, 0] }
        },
        totalBounced: {
          $sum: { $cond: [{ $eq: ['$status', 'bounced'] }, 1, 0] }
        },
        totalFailed: {
          $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
        }
      }
    }
  ]);

  return stats[0] || {
    totalSent: 0,
    totalOpened: 0,
    totalClicked: 0,
    totalReplied: 0,
    totalBounced: 0,
    totalFailed: 0
  };
};

/**
 * Static method to get daily email performance
 * @param {ObjectId} campaignId - Campaign ID
 * @param {number} days - Number of days to look back
 * @returns {Promise<Array>} - Daily statistics
 */
emailLogSchema.statics.getDailyPerformance = async function(campaignId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const performance = await this.aggregate([
    {
      $match: {
        campaignId: mongoose.Types.ObjectId(campaignId),
        sentAt: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: {
          $dateToString: { format: '%Y-%m-%d', date: '$sentAt' }
        },
        sent: { $sum: 1 },
        opened: {
          $sum: { $cond: [{ $gte: ['$openCount', 1] }, 1, 0] }
        },
        clicked: {
          $sum: { $cond: [{ $gte: ['$clickCount', 1] }, 1, 0] }
        },
        replied: {
          $sum: { $cond: ['$replyReceived', 1, 0] }
        }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  return performance;
};

module.exports = mongoose.model('EmailLog', emailLogSchema);
