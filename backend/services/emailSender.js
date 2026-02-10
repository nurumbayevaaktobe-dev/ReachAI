const nodemailer = require('nodemailer');
const logger = require('../utils/logger');
const { EMAIL } = require('../config/constants');
const EmailLog = require('../models/EmailLog');

/**
 * Email Sender Service with Account Rotation
 * Handles sending emails through multiple SMTP accounts with tracking
 */

class EmailSender {
  constructor(user) {
    this.user = user;
    this.accounts = user.emailAccounts || [];
    this.currentIndex = 0;
  }

  /**
   * Get available email account with quota
   * @returns {Object|null} - Email account or null
   */
  getAvailableAccount() {
    if (!this.accounts || this.accounts.length === 0) {
      throw new Error('No email accounts configured');
    }

    // Reset daily counters if 24 hours passed
    const now = new Date();
    this.accounts.forEach(acc => {
      const hoursSinceReset = (now - new Date(acc.lastReset)) / (1000 * 60 * 60);
      if (hoursSinceReset >= 24) {
        acc.dailySent = 0;
        acc.lastReset = now;
      }
    });

    // Find account with available quota
    const activeAccounts = this.accounts.filter(acc => acc.isActive !== false);

    for (let i = 0; i < activeAccounts.length; i++) {
      const index = (this.currentIndex + i) % activeAccounts.length;
      const account = activeAccounts[index];

      if (account.dailySent < EMAIL.GMAIL_DAILY_LIMIT) {
        this.currentIndex = (index + 1) % activeAccounts.length;
        return account;
      }
    }

    throw new Error('All email accounts reached daily limit');
  }

  /**
   * Create nodemailer transporter
   * @param {Object} account - Email account
   * @returns {Object} - Nodemailer transporter
   */
  createTransporter(account) {
    return nodemailer.createTransporter({
      host: account.smtpHost || EMAIL.DEFAULT_SMTP_HOST,
      port: account.smtpPort || EMAIL.DEFAULT_SMTP_PORT,
      secure: false, // Use TLS
      auth: {
        user: account.smtpUser,
        pass: account.smtpPassword
      },
      tls: {
        rejectUnauthorized: false
      }
    });
  }

  /**
   * Add tracking pixel to email HTML
   * @param {string} body - Email body
   * @param {string} leadId - Lead ID
   * @returns {string} - HTML with tracking pixel
   */
  addTrackingPixel(body, leadId) {
    const trackingUrl = `${process.env.BACKEND_URL || 'http://localhost:5000'}/api/track/open/${leadId}`;
    const pixel = `<img src="${trackingUrl}" width="1" height="1" style="display:none;" alt="" />`;

    // Convert plain text to HTML if needed
    let html = body.includes('<') ? body : body.replace(/\n/g, '<br>');

    return html + pixel;
  }

  /**
   * Add link tracking to email
   * @param {string} html - Email HTML
   * @param {string} leadId - Lead ID
   * @returns {string} - HTML with tracked links
   */
  addLinkTracking(html, leadId) {
    const trackingBase = `${process.env.BACKEND_URL || 'http://localhost:5000'}/api/track/click/${leadId}`;

    // Replace all href attributes
    return html.replace(
      /<a\s+([^>]*?)href=["']([^"']+)["']/gi,
      (match, before, url) => {
        // Skip if already a tracking link
        if (url.includes('/api/track/')) {
          return match;
        }

        const trackedUrl = `${trackingBase}?url=${encodeURIComponent(url)}`;
        return `<a ${before}href="${trackedUrl}"`;
      }
    );
  }

  /**
   * Send email
   * @param {Object} options - Email options
   * @returns {Promise<Object>} - { success, messageId, error }
   */
  async send(options) {
    const { to, subject, body, lead, campaign, sequenceStep = 1 } = options;

    try {
      // Validate inputs
      if (!to || !subject || !body) {
        throw new Error('To, subject, and body are required');
      }

      // Get available account
      const account = this.getAvailableAccount();

      // Create transporter
      const transporter = this.createTransporter(account);

      // Prepare email content
      let htmlBody = this.addTrackingPixel(body, lead._id);
      htmlBody = this.addLinkTracking(htmlBody, lead._id);

      const mailOptions = {
        from: `"${this.user.name}" <${account.smtpUser}>`,
        to: to,
        subject: subject,
        text: body,
        html: htmlBody,
        headers: {
          'X-Campaign-ID': campaign._id.toString(),
          'X-Lead-ID': lead._id.toString()
        }
      };

      // Send email
      const info = await transporter.sendMail(mailOptions);

      // Update account counter
      account.dailySent++;
      await this.user.save();

      // Create email log
      await EmailLog.create({
        leadId: lead._id,
        campaignId: campaign._id,
        userId: this.user._id,
        from: account.smtpUser,
        to: to,
        subject: subject,
        body: body,
        sequenceStep: sequenceStep,
        status: 'sent',
        messageId: info.messageId,
        provider: 'gmail',
        sentAt: new Date()
      });

      logger.logEmail('sent', {
        to,
        from: account.smtpUser,
        leadId: lead._id,
        campaignId: campaign._id,
        messageId: info.messageId
      });

      return {
        success: true,
        messageId: info.messageId,
        sentFrom: account.smtpUser
      };

    } catch (error) {
      logger.error('Email send failed:', {
        error: error.message,
        to,
        leadId: lead?._id,
        campaignId: campaign?._id
      });

      // Create failed log
      if (lead && campaign) {
        await EmailLog.create({
          leadId: lead._id,
          campaignId: campaign._id,
          userId: this.user._id,
          to: to,
          subject: subject,
          body: body,
          sequenceStep: sequenceStep,
          status: 'failed',
          error: {
            message: error.message,
            code: error.code,
            timestamp: new Date()
          },
          sentAt: new Date()
        });
      }

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Send batch of emails with delays
   * @param {Array} emails - Array of email options
   * @param {number} delayMs - Delay between emails in milliseconds
   * @returns {Promise<Array>} - Array of results
   */
  async sendBatch(emails, delayMs = 5000) {
    const results = [];

    for (const emailOptions of emails) {
      const result = await this.send(emailOptions);
      results.push(result);

      // Wait before sending next email
      if (delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }

    return results;
  }

  /**
   * Test email account connection
   * @param {Object} account - Email account to test
   * @returns {Promise<Object>} - { success, error }
   */
  static async testConnection(account) {
    try {
      const transporter = nodemailer.createTransporter({
        host: account.smtpHost || EMAIL.DEFAULT_SMTP_HOST,
        port: account.smtpPort || EMAIL.DEFAULT_SMTP_PORT,
        secure: false,
        auth: {
          user: account.smtpUser,
          pass: account.smtpPassword
        },
        tls: {
          rejectUnauthorized: false
        }
      });

      await transporter.verify();

      logger.info('Email account verified:', {
        email: account.smtpUser,
        host: account.smtpHost
      });

      return { success: true };

    } catch (error) {
      logger.error('Email account verification failed:', {
        email: account.smtpUser,
        error: error.message
      });

      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = EmailSender;
