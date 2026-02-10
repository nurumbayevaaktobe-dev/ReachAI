const logger = require('../utils/logger');
const Campaign = require('../models/Campaign');
const Lead = require('../models/Lead');
const { findLeadsForCampaign } = require('../services/linkedinScraper');
const { enrichLead } = require('../services/leadEnricher');
const { generatePersonalizedEmail } = require('../services/aiGenerator');

/**
 * Campaign Worker - Background Job Processor
 * Handles campaign execution: finding leads, enriching data, generating emails
 */

/**
 * Process campaign - find leads, enrich, generate emails
 * @param {string} campaignId - Campaign ID
 * @returns {Promise<Object>} - Processing results
 */
const processCampaign = async (campaignId) => {
  try {
    const campaign = await Campaign.findById(campaignId);

    if (!campaign) {
      logger.warn('Campaign not found:', campaignId);
      return { success: false, error: 'Campaign not found' };
    }

    if (campaign.status !== 'active') {
      logger.info('Campaign not active, skipping:', campaignId);
      return { success: false, error: 'Campaign not active' };
    }

    logger.info('Processing campaign:', {
      campaignId,
      name: campaign.name,
      status: campaign.status
    });

    const results = {
      leadsFound: 0,
      leadsEnriched: 0,
      emailsGenerated: 0,
      errors: []
    };

    // Step 1: Find leads if we haven't reached target
    if (campaign.stats.leadsFound < campaign.targetLeadCount) {
      try {
        const leadsToFind = Math.min(
          10, // Find 10 at a time
          campaign.targetLeadCount - campaign.stats.leadsFound
        );

        const newLeads = await findLeadsForCampaign(campaign, leadsToFind);
        results.leadsFound = newLeads.length;

        logger.info('Leads found:', {
          campaignId,
          count: newLeads.length
        });

      } catch (error) {
        logger.error('Lead finding failed:', error);
        results.errors.push(`Lead finding: ${error.message}`);
      }
    }

    // Step 2: Enrich leads without email
    const unenrichedLeads = await Lead.find({
      campaignId: campaign._id,
      status: 'new',
      email: null
    }).limit(5);

    for (const lead of unenrichedLeads) {
      try {
        await enrichLead(lead, campaign);
        results.leadsEnriched++;
      } catch (error) {
        logger.error('Lead enrichment failed:', {
          leadId: lead._id,
          error: error.message
        });
        results.errors.push(`Enrichment ${lead._id}: ${error.message}`);
      }

      // Small delay between enrichments
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    // Step 3: Generate emails for enriched leads
    const leadsNeedingEmails = await Lead.find({
      campaignId: campaign._id,
      status: 'enriched',
      email: { $exists: true, $ne: null },
      generatedEmail: { $exists: false }
    }).limit(5);

    for (const lead of leadsNeedingEmails) {
      try {
        const emailContent = await generatePersonalizedEmail(lead, campaign);

        lead.generatedEmail = emailContent;
        lead.status = 'ready';
        await lead.save();

        campaign.stats.emailsGenerated++;
        results.emailsGenerated++;

      } catch (error) {
        logger.error('Email generation failed:', {
          leadId: lead._id,
          error: error.message
        });
        results.errors.push(`Email gen ${lead._id}: ${error.message}`);
      }

      // Small delay between generations
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    // Save campaign
    campaign.lastProcessedAt = new Date();
    await campaign.save();

    logger.info('Campaign processing completed:', {
      campaignId,
      results
    });

    return { success: true, results };

  } catch (error) {
    logger.error('Campaign processing failed:', {
      campaignId,
      error: error.message
    });

    return { success: false, error: error.message };
  }
};

/**
 * Start campaign worker for a specific campaign
 * @param {string} campaignId - Campaign ID
 */
const startCampaignWorker = async (campaignId) => {
  try {
    logger.info('Starting campaign worker:', campaignId);

    // Initial processing
    await processCampaign(campaignId);

    // Note: For Bull queue integration, you would add the job here
    // For now, we process immediately

    return { success: true };

  } catch (error) {
    logger.error('Failed to start campaign worker:', error);
    throw error;
  }
};

module.exports = {
  processCampaign,
  startCampaignWorker
};
