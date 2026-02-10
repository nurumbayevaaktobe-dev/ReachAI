const cheerio = require('cheerio');
const logger = require('../utils/logger');
const { SCRAPING } = require('../config/constants');
const { extractDomain } = require('../utils/helpers');

/**
 * Website Scraping Service
 * Extracts company information from websites for lead enrichment
 */

/**
 * Scrape company website for information
 * @param {string} companyName - Company name or URL
 * @returns {Promise<Object>} - Scraped data
 */
const scrapeCompanyWebsite = async (companyName) => {
  try {
    if (!companyName) {
      throw new Error('Company name is required');
    }

    // Extract or build domain
    const domain = extractDomain(companyName);

    if (!domain) {
      logger.warn('Could not extract domain from company name:', companyName);
      return null;
    }

    // Try HTTPS first, fallback to HTTP
    const urls = [
      `https://${domain}`,
      `http://${domain}`,
      `https://www.${domain}`,
      `http://www.${domain}`
    ];

    let html = null;
    let finalUrl = null;

    for (const url of urls) {
      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'User-Agent': SCRAPING.USER_AGENT,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1'
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(SCRAPING.TIMEOUT)
        });

        if (response.ok) {
          html = await response.text();
          finalUrl = response.url;
          break;
        }
      } catch (error) {
        // Try next URL
        continue;
      }
    }

    if (!html) {
      logger.warn('Could not fetch website:', domain);
      return null;
    }

    // Parse HTML
    const $ = cheerio.load(html);

    // Extract data
    const data = {
      domain: domain,
      url: finalUrl,
      title: $('title').text().trim() || '',
      description: $('meta[name="description"]').attr('content')?.trim() || '',
      keywords: $('meta[name="keywords"]').attr('content')?.trim() || '',

      // Extract headings
      headings: [],

      // Social links
      socialLinks: {
        twitter: null,
        facebook: null,
        linkedin: null,
        github: null
      },

      // Technologies detected
      technologies: [],

      // Contact information
      emails: [],
      phones: [],

      // Additional metadata
      hasJobPostings: false,
      hasBlog: false,

      scrapedAt: new Date()
    };

    // Extract headings (H1, H2)
    $('h1, h2').each((i, el) => {
      const text = $(el).text().trim();
      if (text && text.length < 200 && data.headings.length < 10) {
        data.headings.push(text);
      }
    });

    // Detect technologies
    data.technologies = detectTechnologies($, html);

    // Extract social links
    $('a[href*="twitter.com"], a[href*="x.com"]').each((i, el) => {
      if (!data.socialLinks.twitter) {
        data.socialLinks.twitter = $(el).attr('href');
      }
    });

    $('a[href*="facebook.com"]').each((i, el) => {
      if (!data.socialLinks.facebook) {
        data.socialLinks.facebook = $(el).attr('href');
      }
    });

    $('a[href*="linkedin.com"]').each((i, el) => {
      if (!data.socialLinks.linkedin) {
        data.socialLinks.linkedin = $(el).attr('href');
      }
    });

    $('a[href*="github.com"]').each((i, el) => {
      if (!data.socialLinks.github) {
        data.socialLinks.github = $(el).attr('href');
      }
    });

    // Check for careers/jobs page
    const pageText = $('body').text().toLowerCase();
    data.hasJobPostings = pageText.includes('careers') ||
                          pageText.includes('jobs') ||
                          pageText.includes('join our team') ||
                          $('a[href*="careers"], a[href*="jobs"]').length > 0;

    data.hasBlog = pageText.includes('blog') ||
                   $('a[href*="blog"]').length > 0;

    logger.info('Website scraped successfully:', {
      domain,
      title: data.title,
      technologies: data.technologies
    });

    return data;

  } catch (error) {
    logger.error('Website scraping failed:', {
      companyName,
      error: error.message
    });

    return null;
  }
};

/**
 * Detect technologies used on website
 * @param {Object} $ - Cheerio instance
 * @param {string} html - HTML source
 * @returns {Array<string>} - Array of detected technologies
 */
const detectTechnologies = ($, html) => {
  const technologies = new Set();

  // JavaScript frameworks and libraries
  if (html.includes('react')) technologies.add('React');
  if (html.includes('vue')) technologies.add('Vue.js');
  if (html.includes('angular')) technologies.add('Angular');
  if (html.includes('jquery')) technologies.add('jQuery');
  if (html.includes('next.js') || html.includes('__NEXT')) technologies.add('Next.js');

  // CSS frameworks
  if (html.includes('bootstrap')) technologies.add('Bootstrap');
  if (html.includes('tailwind')) technologies.add('Tailwind CSS');

  // Analytics
  if (html.includes('google-analytics') || html.includes('gtag')) {
    technologies.add('Google Analytics');
  }
  if (html.includes('gtm') || html.includes('googletagmanager')) {
    technologies.add('Google Tag Manager');
  }

  // E-commerce
  if (html.includes('shopify')) technologies.add('Shopify');
  if (html.includes('woocommerce')) technologies.add('WooCommerce');

  // CMS
  if (html.includes('wordpress') || html.includes('wp-content')) {
    technologies.add('WordPress');
  }
  if (html.includes('drupal')) technologies.add('Drupal');

  // Other services
  if (html.includes('stripe')) technologies.add('Stripe');
  if (html.includes('intercom')) technologies.add('Intercom');
  if (html.includes('hubspot')) technologies.add('HubSpot');
  if (html.includes('salesforce')) technologies.add('Salesforce');

  // Cloud providers (from meta tags or scripts)
  if (html.includes('aws') || html.includes('amazonaws')) technologies.add('AWS');
  if (html.includes('cloudflare')) technologies.add('Cloudflare');

  return Array.from(technologies);
};

module.exports = {
  scrapeCompanyWebsite,
  detectTechnologies
};
