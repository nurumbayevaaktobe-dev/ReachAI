const cron = require('node-cron');
const logger = require('../utils/logger');
const Campaign = require('../models/Campaign');
const Lead = require('../models/Lead');
const User = require('../models/User');
const EmailSender = require('../services/emailSender');
const { isWithinBusinessHours } = require('../utils/helpers');

/**
 * Email Scheduler - Cron Job
 * Schedules and sends emails during business hours
 */

let schedulerRunning = false;

/**
 * Send scheduled emails for active campaigns
 */
const sendScheduledEmails = async () => {
  if (schedulerRunning) {
    logger.warn('Email scheduler already running, skipping');
    return;
  }

  schedulerRunning = true;

  try {
    logger.info('Starting email scheduler...');

    const now = new Date();
    const currentHour = now.getHours();
    const currentDay = now.getDay();

    // Get all active campaigns
    const activeCampaigns = await Campaign.find({ status: 'active' });

    logger.info(`Found ${activeCampaigns.length} active campaigns`);

    for (const campaign of activeCampaigns) {
      try {
        // Check if within business hours for this campaign
        const schedule = campaign.settings.sendingSchedule || {};
        const startHour = schedule.startHour || 9;
        const endHour = schedule.endHour || 17;
        const daysOfWeek = schedule.daysOfWeek || [1, 2, 3, 4, 5]; // Mon-Fri

        if (currentHour < startHour || currentHour >= endHour) {
          logger.info(`Outside business hours for campaign ${campaign._id}`);
          continue;
        }

        if (!daysOfWeek.includes(currentDay)) {
          logger.info(`Not a sending day for campaign ${campaign._id}`);
          continue;
        }

        // Get user
        const user = await User.findById(campaign.userId);
        if (!user || !user.emailAccounts || user.emailAccounts.length === 0) {
          logger.warn(`No email accounts configured for campaign ${campaign._id}`);
          continue;
        }

        // Get leads ready to email
        const emailsPerDay = campaign.settings.emailsPerDay || 20;
        const leads = await Lead.find({
          campaignId: campaign._id,
          status: 'ready',
          email: { $exists: true, $ne: null },
          generatedEmail: { $exists: true }
        })
          .limit(Math.min(emailsPerDay, 10)) // Max 10 per run
          .sort({ createdAt: 1 });

        if (leads.length === 0) {
          logger.info(`No leads ready to email for campaign ${campaign._id}`);
          continue;
        }

        logger.info(`Sending emails for campaign ${campaign._id}:`, {
          leadsCount: leads.length
        });

        // Create email sender
        const emailSender = new EmailSender(user);

        // Send emails with delays
        for (const lead of leads) {
          try {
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

              logger.info('Email sent:', {
                campaignId: campaign._id,
                leadId: lead._id,
                email: lead.email
              });

            } else {
              logger.error('Email send failed:', {
                leadId: lead._id,
                error: result.error
              });
            }

            // Random delay between emails (30-90 seconds)
            const delay = 30000 + Math.random() * 60000;
            await new Promise(resolve => setTimeout(resolve, delay));

          } catch (error) {
            logger.error('Email sending error:', {
              leadId: lead._id,
              error: error.message
            });
          }
        }

        // Save campaign stats
        await campaign.save();

      } catch (error) {
        logger.error('Campaign email sending failed:', {
          campaignId: campaign._id,
          error: error.message
        });
      }
    }

    logger.info('Email scheduler completed');

  } catch (error) {
    logger.error('Email scheduler error:', error);
  } finally {
    schedulerRunning = false;
  }
};

/**
 * Start the email scheduler cron job
 */
const startEmailScheduler = () => {
  logger.info('Starting email scheduler cron job...');

  // Run every hour
  cron.schedule('0 * * * *', () => {
    logger.info('Email scheduler triggered');
    sendScheduledEmails();
  });

  logger.info('Email scheduler started (runs every hour)');
};

module.exports = {
  sendScheduledEmails,
  startEmailScheduler
};
