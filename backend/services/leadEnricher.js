const logger = require('../utils/logger');
const { scrapeCompanyWebsite } = require('./websiteScraper');
const { findEmail } = require('./emailFinder');
const Lead = require('../models/Lead');

/**
 * Lead Enrichment Service
 * Enriches leads with additional data (email, company info, etc.)
 */

/**
 * Enrich single lead
 * @param {Object} lead - Lead object
 * @param {Object} campaign - Campaign object
 * @returns {Promise<Object>} - Enriched lead
 */
const enrichLead = async (lead, campaign) => {
  try {
    logger.info('Enriching lead:', {
      leadId: lead._id,
      name: lead.name,
      company: lead.company
    });

    lead.status = 'enriching';
    await lead.save();

    let enriched = false;

    // Step 1: Find email if not present
    if (!lead.email && lead.name && lead.company) {
      try {
        const email = await findEmail(lead);

        if (email) {
          lead.email = email;
          lead.emailVerified = true;
          enriched = true;

          logger.info('Email found for lead:', {
            leadId: lead._id,
            email
          });
        }
      } catch (error) {
        logger.warn('Email finding failed:', {
          leadId: lead._id,
          error: error.message
        });
      }
    }

    // Step 2: Scrape company website for additional context
    if (lead.company && !lead.enrichedData) {
      try {
        const companyData = await scrapeCompanyWebsite(lead.company);

        if (companyData) {
          lead.enrichedData = {
            companyWebsite: companyData.url,
            companyDescription: companyData.description || companyData.title,
            companySize: null,
            companyIndustry: null,
            technologies: companyData.technologies || [],
            recentNews: companyData.headings || [],
            socialLinks: companyData.socialLinks || {},
            enrichedAt: new Date()
          };

          enriched = true;

          logger.info('Company data scraped for lead:', {
            leadId: lead._id,
            domain: companyData.domain
          });
        }
      } catch (error) {
        logger.warn('Website scraping failed:', {
          leadId: lead._id,
          company: lead.company,
          error: error.message
        });
      }
    }

    // Update status
    if (enriched) {
      lead.status = 'enriched';

      // Update campaign stats
      if (campaign) {
        campaign.stats.leadsEnriched++;
        await campaign.save();
      }
    } else {
      lead.status = 'enriched'; // Mark as enriched even if no new data
    }

    await lead.save();

    logger.info('Lead enrichment completed:', {
      leadId: lead._id,
      hasEmail: !!lead.email,
      hasEnrichedData: !!lead.enrichedData
    });

    return lead;

  } catch (error) {
    logger.error('Lead enrichment failed:', {
      leadId: lead._id,
      error: error.message
    });

    lead.status = 'new'; // Reset status on error
    await lead.save();

    throw error;
  }
};

/**
 * Enrich multiple leads in batch
 * @param {Array} leads - Array of lead objects
 * @param {Object} campaign - Campaign object
 * @param {Object} options - Options (maxConcurrent, delay)
 * @returns {Promise<Array>} - Array of enrichment results
 */
const batchEnrichLeads = async (leads, campaign, options = {}) => {
  const { maxConcurrent = 5, delay = 3000 } = options;
  const results = [];

  logger.info('Starting batch lead enrichment:', {
    campaignId: campaign._id,
    leadsCount: leads.length
  });

  // Process in batches
  for (let i = 0; i < leads.length; i += maxConcurrent) {
    const batch = leads.slice(i, i + maxConcurrent);

    const batchPromises = batch.map(async (lead) => {
      try {
        const enrichedLead = await enrichLead(lead, campaign);
        return {
          leadId: lead._id,
          success: true,
          hasEmail: !!enrichedLead.email,
          hasEnrichedData: !!enrichedLead.enrichedData
        };
      } catch (error) {
        return {
          leadId: lead._id,
          success: false,
          error: error.message
        };
      }
    });

    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);

    // Delay between batches to avoid rate limiting
    if (i + maxConcurrent < leads.length && delay > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  const successCount = results.filter(r => r.success).length;

  logger.info('Batch enrichment completed:', {
    campaignId: campaign._id,
    total: leads.length,
    successful: successCount,
    failed: leads.length - successCount
  });

  return results;
};

/**
 * Check if lead needs enrichment
 * @param {Object} lead - Lead object
 * @returns {boolean} - True if needs enrichment
 */
const needsEnrichment = (lead) => {
  // Needs enrichment if missing email or company data
  return !lead.email || !lead.enrichedData;
};

/**
 * Get enrichment progress for campaign
 * @param {string} campaignId - Campaign ID
 * @returns {Promise<Object>} - Enrichment statistics
 */
const getEnrichmentProgress = async (campaignId) => {
  try {
    const Lead = require('../models/Lead');

    const total = await Lead.countDocuments({ campaignId });
    const withEmail = await Lead.countDocuments({
      campaignId,
      email: { $exists: true, $ne: null }
    });
    const withData = await Lead.countDocuments({
      campaignId,
      enrichedData: { $exists: true }
    });
    const fullyEnriched = await Lead.countDocuments({
      campaignId,
      email: { $exists: true, $ne: null },
      enrichedData: { $exists: true }
    });

    return {
      total,
      withEmail,
      withData,
      fullyEnriched,
      emailRate: total > 0 ? ((withEmail / total) * 100).toFixed(2) : 0,
      dataRate: total > 0 ? ((withData / total) * 100).toFixed(2) : 0,
      completionRate: total > 0 ? ((fullyEnriched / total) * 100).toFixed(2) : 0
    };

  } catch (error) {
    logger.error('Failed to get enrichment progress:', error);
    throw error;
  }
};

module.exports = {
  enrichLead,
  batchEnrichLeads,
  needsEnrichment,
  getEnrichmentProgress
};
