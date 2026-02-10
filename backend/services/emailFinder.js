const SMTPConnection = require('smtp-connection');
const logger = require('../utils/logger');
const { generateEmailPatterns, extractDomain } = require('../utils/helpers');

/**
 * Email Finder Service
 * Finds and verifies email addresses using pattern matching and SMTP verification
 */

/**
 * Find email address for a lead
 * @param {Object} lead - Lead object with name and company
 * @returns {Promise<string|null>} - Email address or null
 */
const findEmail = async (lead) => {
  try {
    const { name, company } = lead;

    if (!name || !company) {
      logger.warn('Name and company required for email finding');
      return null;
    }

    // Extract domain from company
    const domain = extractDomain(company);

    if (!domain) {
      logger.warn('Could not extract domain from company:', company);
      return null;
    }

    // Generate possible email patterns
    const patterns = generateEmailPatterns(name, domain);

    if (patterns.length === 0) {
      logger.warn('No email patterns generated for:', name);
      return null;
    }

    logger.info('Testing email patterns:', {
      leadId: lead._id,
      name,
      domain,
      patternsCount: patterns.length
    });

    // Test each pattern
    for (const email of patterns) {
      try {
        const isValid = await verifyEmailSMTP(email, domain);

        if (isValid) {
          logger.info('Valid email found:', {
            leadId: lead._id,
            email
          });

          return email;
        }

        // Small delay between checks to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));

      } catch (error) {
        logger.warn('Email verification error:', {
          email,
          error: error.message
        });
        continue;
      }
    }

    logger.info('No valid email found for lead:', lead._id);
    return null;

  } catch (error) {
    logger.error('Email finding failed:', {
      leadId: lead._id,
      error: error.message
    });

    return null;
  }
};

/**
 * Verify email address using SMTP
 * @param {string} email - Email address to verify
 * @param {string} domain - Domain to check MX records
 * @returns {Promise<boolean>} - True if email exists
 */
const verifyEmailSMTP = async (email, domain) => {
  return new Promise((resolve, reject) => {
    try {
      // Get MX records first
      const dns = require('dns');

      dns.resolveMx(domain, (err, addresses) => {
        if (err || !addresses || addresses.length === 0) {
          logger.warn('No MX records found for domain:', domain);
          return resolve(false);
        }

        // Sort by priority (lower number = higher priority)
        addresses.sort((a, b) => a.priority - b.priority);

        const mxHost = addresses[0].exchange;

        // Create SMTP connection
        const connection = new SMTPConnection({
          host: mxHost,
          port: 25,
          tls: {
            rejectUnauthorized: false
          },
          connectionTimeout: 10000,
          greetingTimeout: 5000,
          socketTimeout: 10000
        });

        let emailExists = false;

        connection.on('error', (err) => {
          logger.warn('SMTP connection error:', {
            email,
            mxHost,
            error: err.message
          });
          connection.close();
          resolve(false);
        });

        connection.connect((err) => {
          if (err) {
            connection.close();
            return resolve(false);
          }

          // Send EHLO/HELO
          connection.send('MAIL FROM: <verify@outreachai.com>', (err) => {
            if (err) {
              connection.quit();
              return resolve(false);
            }

            // Verify recipient
            connection.send(`RCPT TO: <${email}>`, (err, info) => {
              connection.quit();

              if (err) {
                // 550 = User not found
                // 551, 553 = User unknown
                if (err.responseCode === 550 ||
                    err.responseCode === 551 ||
                    err.responseCode === 553) {
                  return resolve(false);
                }

                // Other errors might be temporary
                return resolve(false);
              }

              // 250 = OK, email exists
              // 251 = User not local, will forward
              if (info.responseCode === 250 || info.responseCode === 251) {
                emailExists = true;
              }

              resolve(emailExists);
            });
          });
        });

        // Timeout fallback
        setTimeout(() => {
          connection.close();
          resolve(false);
        }, 15000);
      });

    } catch (error) {
      logger.error('SMTP verification error:', {
        email,
        error: error.message
      });
      resolve(false);
    }
  });
};

/**
 * Batch find emails for multiple leads
 * @param {Array} leads - Array of lead objects
 * @param {Object} options - Options (maxConcurrent, delay)
 * @returns {Promise<Array>} - Array of results
 */
const batchFindEmails = async (leads, options = {}) => {
  const { maxConcurrent = 3, delay = 2000 } = options;
  const results = [];

  // Process in batches to avoid overwhelming SMTP servers
  for (let i = 0; i < leads.length; i += maxConcurrent) {
    const batch = leads.slice(i, i + maxConcurrent);

    const batchPromises = batch.map(async (lead) => {
      try {
        const email = await findEmail(lead);
        return {
          leadId: lead._id,
          success: true,
          email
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

    // Delay between batches
    if (i + maxConcurrent < leads.length && delay > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  return results;
};

module.exports = {
  findEmail,
  verifyEmailSMTP,
  batchFindEmails
};
