const express = require('express');
const router = express.Router();
const Lead = require('../models/Lead');
const Campaign = require('../models/Campaign');
const EmailLog = require('../models/EmailLog');
const logger = require('../utils/logger');
const { parseUserAgent } = require('../utils/helpers');

/**
 * Email Tracking Routes
 * Handles email open and click tracking
 */

/**
 * @route   GET /api/track/open/:leadId
 * @desc    Track email open (transparent pixel)
 * @access  Public
 */
router.get('/open/:leadId', async (req, res) => {
  try {
    const { leadId } = req.params;

    // Find lead
    const lead = await Lead.findById(leadId);

    if (lead) {
      // Mark as opened
      await lead.markEmailOpened();

      // Update campaign stats
      const campaign = await Campaign.findById(lead.campaignId);
      if (campaign && !lead.emails[lead.emails.length - 1]?.opened) {
        campaign.stats.emailsOpened++;
        await campaign.save();
      }

      // Update email log
      const emailLog = await EmailLog.findOne({
        leadId,
        status: { $in: ['sent', 'delivered'] }
      }).sort({ sentAt: -1 });

      if (emailLog) {
        await emailLog.recordEvent('opened', {
          userAgent: req.get('user-agent'),
          ipAddress: req.ip,
          ...parseUserAgent(req.get('user-agent'))
        });
      }

      logger.info('Email opened:', { leadId });
    }

  } catch (error) {
    logger.error('Email tracking error:', {
      leadId: req.params.leadId,
      error: error.message
    });
  }

  // Return 1x1 transparent GIF pixel
  const pixel = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'base64'
  );

  res.writeHead(200, {
    'Content-Type': 'image/gif',
    'Content-Length': pixel.length,
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'Expires': '0',
    'Pragma': 'no-cache'
  });

  res.end(pixel);
});

/**
 * @route   GET /api/track/click/:leadId
 * @desc    Track email link click and redirect
 * @access  Public
 */
router.get('/click/:leadId', async (req, res) => {
  try {
    const { leadId } = req.params;
    const { url } = req.query;

    if (!url) {
      return res.status(400).send('URL parameter is required');
    }

    // Find lead
    const lead = await Lead.findById(leadId);

    if (lead) {
      // Mark as clicked
      await lead.markEmailClicked();

      // Update campaign stats
      const campaign = await Campaign.findById(lead.campaignId);
      if (campaign && !lead.emails[lead.emails.length - 1]?.clicked) {
        campaign.stats.emailsClicked++;
        await campaign.save();
      }

      // Update email log
      const emailLog = await EmailLog.findOne({
        leadId,
        status: { $in: ['sent', 'delivered', 'opened'] }
      }).sort({ sentAt: -1 });

      if (emailLog) {
        await emailLog.recordEvent('clicked', {
          url,
          userAgent: req.get('user-agent'),
          ipAddress: req.ip,
          ...parseUserAgent(req.get('user-agent'))
        });
      }

      logger.info('Email link clicked:', { leadId, url });
    }

    // Redirect to actual URL
    res.redirect(decodeURIComponent(url));

  } catch (error) {
    logger.error('Click tracking error:', {
      leadId: req.params.leadId,
      error: error.message
    });

    // Redirect anyway
    if (req.query.url) {
      res.redirect(decodeURIComponent(req.query.url));
    } else {
      res.status(400).send('Invalid tracking link');
    }
  }
});

/**
 * @route   POST /api/track/unsubscribe/:leadId
 * @desc    Handle unsubscribe request
 * @access  Public
 */
router.post('/unsubscribe/:leadId', async (req, res) => {
  try {
    const { leadId } = req.params;

    const lead = await Lead.findById(leadId);

    if (lead) {
      lead.status = 'unsubscribed';
      await lead.save();

      logger.info('Lead unsubscribed:', { leadId });

      res.json({
        message: 'You have been successfully unsubscribed from future emails'
      });
    } else {
      res.status(404).json({
        error: 'Lead not found'
      });
    }

  } catch (error) {
    logger.error('Unsubscribe error:', error);
    res.status(500).json({
      error: 'Failed to process unsubscribe request'
    });
  }
});

module.exports = router;
