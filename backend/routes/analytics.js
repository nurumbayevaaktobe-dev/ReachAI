const express = require('express');
const router = express.Router();
const Campaign = require('../models/Campaign');
const Lead = require('../models/Lead');
const EmailLog = require('../models/EmailLog');
const { authenticateToken } = require('../middleware/auth');
const { asyncHandler, notFoundError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

/**
 * Analytics Routes
 */

/**
 * @route   GET /api/analytics/dashboard
 * @desc    Get dashboard overview analytics
 * @access  Private
 */
router.get('/dashboard', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user._id;

  // Get all campaigns
  const campaigns = await Campaign.find({ userId });
  const totalCampaigns = campaigns.length;
  const activeCampaigns = campaigns.filter(c => c.status === 'active').length;

  // Aggregate campaign stats
  const totalLeads = campaigns.reduce((sum, c) => sum + c.stats.leadsFound, 0);
  const totalEmailsSent = campaigns.reduce((sum, c) => sum + c.stats.emailsSent, 0);
  const totalEmailsOpened = campaigns.reduce((sum, c) => sum + c.stats.emailsOpened, 0);
  const totalEmailsClicked = campaigns.reduce((sum, c) => sum + c.stats.emailsClicked, 0);
  const totalReplies = campaigns.reduce((sum, c) => sum + c.stats.emailsReplied, 0);

  // Calculate rates
  const openRate = totalEmailsSent > 0
    ? ((totalEmailsOpened / totalEmailsSent) * 100).toFixed(2)
    : 0;

  const clickRate = totalEmailsSent > 0
    ? ((totalEmailsClicked / totalEmailsSent) * 100).toFixed(2)
    : 0;

  const replyRate = totalEmailsSent > 0
    ? ((totalReplies / totalEmailsSent) * 100).toFixed(2)
    : 0;

  // Recent activity
  const recentLeads = await Lead.find({
    campaignId: { $in: campaigns.map(c => c._id) }
  })
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('campaignId', 'name');

  res.json({
    overview: {
      totalCampaigns,
      activeCampaigns,
      totalLeads,
      totalEmailsSent,
      totalEmailsOpened,
      totalEmailsClicked,
      totalReplies
    },
    rates: {
      openRate: parseFloat(openRate),
      clickRate: parseFloat(clickRate),
      replyRate: parseFloat(replyRate)
    },
    recentLeads,
    usage: req.user.usageStats
  });
}));

/**
 * @route   GET /api/analytics/campaign/:id
 * @desc    Get detailed campaign analytics
 * @access  Private
 */
router.get('/campaign/:id', authenticateToken, asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({
    _id: req.params.id,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Campaign not found');
  }

  // Get email performance over time
  const emailPerformance = await EmailLog.getDailyPerformance(campaign._id, 30);

  // Get lead status breakdown
  const leadStats = await Lead.aggregate([
    { $match: { campaignId: campaign._id } },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);

  // Conversion funnel
  const funnel = {
    leadsFound: campaign.stats.leadsFound,
    emailsGenerated: campaign.stats.emailsGenerated,
    emailsSent: campaign.stats.emailsSent,
    opened: campaign.stats.emailsOpened,
    clicked: campaign.stats.emailsClicked,
    replied: campaign.stats.emailsReplied,
    meetings: campaign.stats.meetingsBooked
  };

  // Top performing leads
  const topLeads = await Lead.find({
    campaignId: campaign._id
  })
    .sort({ 'engagement.engagementScore': -1 })
    .limit(10);

  res.json({
    campaign: {
      id: campaign._id,
      name: campaign.name,
      status: campaign.status,
      stats: campaign.stats,
      conversionRates: campaign.getConversionRates()
    },
    emailPerformance,
    leadStats,
    funnel,
    topLeads
  });
}));

/**
 * @route   GET /api/analytics/leads-timeline
 * @desc    Get leads acquisition timeline
 * @access  Private
 */
router.get('/leads-timeline', authenticateToken, asyncHandler(async (req, res) => {
  const { campaignId, days = 30 } = req.query;

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(days));

  const query = { createdAt: { $gte: startDate } };

  if (campaignId) {
    query.campaignId = campaignId;
  } else {
    // Get user's campaigns
    const campaigns = await Campaign.find(
      { userId: req.user._id },
      { _id: 1 }
    );
    query.campaignId = { $in: campaigns.map(c => c._id) };
  }

  const timeline = await Lead.aggregate([
    { $match: query },
    {
      $group: {
        _id: {
          $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
        },
        count: { $sum: 1 },
        withEmail: {
          $sum: {
            $cond: [{ $ne: ['$email', null] }, 1, 0]
          }
        }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  res.json({ timeline });
}));

module.exports = router;
