const express = require('express');
const router = express.Router();
const Lead = require('../models/Lead');
const Campaign = require('../models/Campaign');
const { authenticateToken } = require('../middleware/auth');
const { asyncHandler, notFoundError } = require('../middleware/errorHandler');
const { validatePagination } = require('../utils/validators');
const logger = require('../utils/logger');

/**
 * Lead Management Routes
 */

/**
 * @route   GET /api/leads
 * @desc    Get all leads for user's campaigns
 * @access  Private
 */
router.get('/', authenticateToken, asyncHandler(async (req, res) => {
  const { campaignId, status, page, limit } = req.query;
  const pagination = validatePagination(page, limit);

  // Get user's campaign IDs
  const userCampaigns = await Campaign.find(
    { userId: req.user._id },
    { _id: 1 }
  );
  const campaignIds = userCampaigns.map(c => c._id);

  // Build query
  const query = { campaignId: { $in: campaignIds } };

  if (campaignId) {
    query.campaignId = campaignId;
  }

  if (status) {
    query.status = status;
  }

  const leads = await Lead.find(query)
    .populate('campaignId', 'name status')
    .sort({ createdAt: -1 })
    .limit(pagination.limit)
    .skip((pagination.page - 1) * pagination.limit);

  const total = await Lead.countDocuments(query);

  res.json({
    leads,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit)
    }
  });
}));

/**
 * @route   GET /api/leads/:id
 * @desc    Get lead by ID
 * @access  Private
 */
router.get('/:id', authenticateToken, asyncHandler(async (req, res) => {
  const lead = await Lead.findById(req.params.id)
    .populate('campaignId', 'name status productDescription');

  if (!lead) {
    throw notFoundError('Lead not found');
  }

  // Verify ownership
  const campaign = await Campaign.findOne({
    _id: lead.campaignId,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Lead not found');
  }

  res.json({ lead });
}));

/**
 * @route   PATCH /api/leads/:id
 * @desc    Update lead
 * @access  Private
 */
router.patch('/:id', authenticateToken, asyncHandler(async (req, res) => {
  const lead = await Lead.findById(req.params.id);

  if (!lead) {
    throw notFoundError('Lead not found');
  }

  // Verify ownership
  const campaign = await Campaign.findOne({
    _id: lead.campaignId,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Lead not found');
  }

  const { status, notes, tags } = req.body;

  if (status) {
    lead.status = status;
  }

  if (notes) {
    lead.notes.push({
      content: notes,
      createdAt: new Date()
    });
  }

  if (tags) {
    lead.tags = [...new Set([...lead.tags, ...tags])];
  }

  await lead.save();

  res.json({
    message: 'Lead updated successfully',
    lead
  });
}));

/**
 * @route   POST /api/leads/:id/generate-email
 * @desc    Generate AI email for lead
 * @access  Private
 */
router.post('/:id/generate-email', authenticateToken, asyncHandler(async (req, res) => {
  const lead = await Lead.findById(req.params.id);

  if (!lead) {
    throw notFoundError('Lead not found');
  }

  const campaign = await Campaign.findOne({
    _id: lead.campaignId,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Lead not found');
  }

  // Generate email using AI
  const { generatePersonalizedEmail } = require('../services/aiGenerator');
  const emailContent = await generatePersonalizedEmail(lead, campaign);

  // Save to lead
  lead.generatedEmail = emailContent;
  lead.status = 'ready';
  await lead.save();

  // Update campaign stats
  campaign.stats.emailsGenerated++;
  await campaign.save();

  logger.info('Email generated for lead:', {
    leadId: lead._id,
    campaignId: campaign._id
  });

  res.json({
    message: 'Email generated successfully',
    email: emailContent
  });
}));

/**
 * @route   POST /api/leads/:id/send-email
 * @desc    Send email to lead
 * @access  Private
 */
router.post('/:id/send-email', authenticateToken, asyncHandler(async (req, res) => {
  const lead = await Lead.findById(req.params.id);

  if (!lead) {
    throw notFoundError('Lead not found');
  }

  const campaign = await Campaign.findOne({
    _id: lead.campaignId,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Lead not found');
  }

  if (!lead.email) {
    throw badRequestError('Lead does not have an email address');
  }

  if (!lead.generatedEmail) {
    throw badRequestError('Email not generated yet. Generate email first.');
  }

  // Send email
  const EmailSender = require('../services/emailSender');
  const emailSender = new EmailSender(req.user);

  const result = await emailSender.send({
    to: lead.email,
    subject: lead.generatedEmail.subject,
    body: lead.generatedEmail.body,
    lead,
    campaign,
    sequenceStep: 1
  });

  if (result.success) {
    lead.emails.push({
      sequenceStep: 1,
      subject: lead.generatedEmail.subject,
      body: lead.generatedEmail.body,
      sent: true,
      sentAt: new Date(),
      sentFrom: result.sentFrom
    });
    lead.status = 'contacted';
    lead.lastContactedAt = new Date();
    await lead.save();

    campaign.stats.emailsSent++;
    await campaign.save();

    res.json({
      message: 'Email sent successfully',
      result
    });
  } else {
    throw new Error(`Email sending failed: ${result.error}`);
  }
}));

module.exports = router;
