const express = require('express');
const router = express.Router();
const Campaign = require('../models/Campaign');
const Lead = require('../models/Lead');
const { authenticateToken, checkQuota } = require('../middleware/auth');
const { asyncHandler, notFoundError, badRequestError } = require('../middleware/errorHandler');
const { validateCampaignName, validateProductDescription, validateICP, validatePagination } = require('../utils/validators');
const { HTTP_STATUS, SUCCESS } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * Campaign Management Routes
 */

/**
 * @route   POST /api/campaigns
 * @desc    Create new campaign
 * @access  Private
 */
router.post('/', authenticateToken, checkQuota('leads'), asyncHandler(async (req, res) => {
  const { name, icp, productDescription, targetLeadCount, emailSequence, settings } = req.body;

  // Validate inputs
  const nameValidation = validateCampaignName(name);
  if (!nameValidation.isValid) {
    throw badRequestError(nameValidation.error);
  }

  const descValidation = validateProductDescription(productDescription);
  if (!descValidation.isValid) {
    throw badRequestError(descValidation.error);
  }

  const icpValidation = validateICP(icp);
  if (!icpValidation.isValid) {
    throw badRequestError(icpValidation.error);
  }

  // Create campaign
  const campaign = await Campaign.create({
    userId: req.user._id,
    name: nameValidation.name,
    icp,
    productDescription: descValidation.description,
    targetLeadCount: targetLeadCount || 50,
    emailSequence: emailSequence || [{
      step: 1,
      delayDays: 0,
      template: '',
      subject: ''
    }],
    settings: settings || {}
  });

  logger.logDatabase('create', 'Campaign', { campaignId: campaign._id });

  res.status(HTTP_STATUS.CREATED).json({
    message: SUCCESS.CAMPAIGN_CREATED,
    campaign
  });
}));

/**
 * @route   GET /api/campaigns
 * @desc    Get all user campaigns
 * @access  Private
 */
router.get('/', authenticateToken, asyncHandler(async (req, res) => {
  const { status, page, limit } = req.query;
  const pagination = validatePagination(page, limit);

  const query = { userId: req.user._id };
  if (status) {
    query.status = status;
  }

  const campaigns = await Campaign.find(query)
    .sort({ createdAt: -1 })
    .limit(pagination.limit)
    .skip((pagination.page - 1) * pagination.limit);

  const total = await Campaign.countDocuments(query);

  res.json({
    campaigns,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit)
    }
  });
}));

/**
 * @route   GET /api/campaigns/:id
 * @desc    Get campaign by ID
 * @access  Private
 */
router.get('/:id', authenticateToken, asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({
    _id: req.params.id,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Campaign not found');
  }

  // Get leads for this campaign
  const leads = await Lead.find({ campaignId: campaign._id })
    .sort({ createdAt: -1 })
    .limit(100);

  res.json({
    campaign,
    leads,
    stats: campaign.stats,
    conversionRates: campaign.getConversionRates()
  });
}));

/**
 * @route   PATCH /api/campaigns/:id
 * @desc    Update campaign
 * @access  Private
 */
router.patch('/:id', authenticateToken, asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({
    _id: req.params.id,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Campaign not found');
  }

  const { name, status, settings, targetLeadCount } = req.body;

  if (name) {
    const validation = validateCampaignName(name);
    if (!validation.isValid) {
      throw badRequestError(validation.error);
    }
    campaign.name = validation.name;
  }

  if (status && ['draft', 'active', 'paused', 'completed'].includes(status)) {
    campaign.status = status;
  }

  if (settings) {
    campaign.settings = { ...campaign.settings, ...settings };
  }

  if (targetLeadCount) {
    campaign.targetLeadCount = targetLeadCount;
  }

  await campaign.save();

  logger.logDatabase('update', 'Campaign', { campaignId: campaign._id, status: campaign.status });

  res.json({
    message: SUCCESS.CAMPAIGN_UPDATED,
    campaign
  });
}));

/**
 * @route   DELETE /api/campaigns/:id
 * @desc    Delete campaign
 * @access  Private
 */
router.delete('/:id', authenticateToken, asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({
    _id: req.params.id,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Campaign not found');
  }

  // Delete all leads associated with this campaign
  await Lead.deleteMany({ campaignId: campaign._id });

  // Delete campaign
  await Campaign.deleteOne({ _id: campaign._id });

  logger.logDatabase('delete', 'Campaign', { campaignId: campaign._id });

  res.json({
    message: SUCCESS.CAMPAIGN_DELETED
  });
}));

/**
 * @route   POST /api/campaigns/:id/launch
 * @desc    Launch campaign (start finding leads)
 * @access  Private
 */
router.post('/:id/launch', authenticateToken, asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({
    _id: req.params.id,
    userId: req.user._id
  });

  if (!campaign) {
    throw notFoundError('Campaign not found');
  }

  if (campaign.status !== 'draft') {
    throw badRequestError('Only draft campaigns can be launched');
  }

  campaign.status = 'active';
  campaign.launchedAt = new Date();
  await campaign.save();

  // Start campaign processing (queue job)
  const { startCampaignWorker } = require('../jobs/campaignWorker');
  await startCampaignWorker(campaign._id);

  logger.info('Campaign launched:', { campaignId: campaign._id });

  res.json({
    message: 'Campaign launched successfully',
    campaign
  });
}));

module.exports = router;
