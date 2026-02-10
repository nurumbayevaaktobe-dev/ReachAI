const Groq = require('groq-sdk');
const logger = require('../utils/logger');
const { AI } = require('../config/constants');
const { retryWithBackoff } = require('../utils/helpers');

/**
 * AI Email Generation Service using Groq API
 * Generates personalized cold emails using Llama 3.1 70B model
 */

// Initialize Groq client
let groqClient = null;

/**
 * Get or create Groq client instance
 * @returns {Groq|null}
 */
const getGroqClient = () => {
  if (!groqClient) {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      logger.warn('GROQ_API_KEY not configured - AI features will not work');
      return null;
    }

    groqClient = new Groq({ apiKey });
    logger.info('Groq client initialized');
  }

  return groqClient;
};

/**
 * Generate personalized email for a lead
 * @param {Object} lead - Lead object with name, jobTitle, company, enrichedData
 * @param {Object} campaign - Campaign object with productDescription
 * @param {Object} options - Generation options (temperature, maxTokens)
 * @returns {Promise<Object>} - { subject, body, generatedAt }
 */
const generatePersonalizedEmail = async (lead, campaign, options = {}) => {
  try {
    const client = getGroqClient();

    if (!client) {
      throw new Error('Groq API client not initialized');
    }

    // Validate inputs
    if (!lead || !campaign) {
      throw new Error('Lead and campaign data are required');
    }

    // Extract lead information
    const { name, jobTitle, company, enrichedData } = lead;
    const { productDescription } = campaign;

    // Build context from enriched data
    const companyInfo = enrichedData?.companyDescription || 'N/A';
    const recentActivities = enrichedData?.headings?.join(', ') || 'N/A';
    const technologies = enrichedData?.technologies?.join(', ') || 'N/A';

    // Create prompt for AI
    const prompt = `You are a B2B sales expert writing a cold outreach email.

LEAD INFORMATION:
- Name: ${name || 'N/A'}
- Job Title: ${jobTitle || 'N/A'}
- Company: ${company || 'N/A'}
- Company Description: ${companyInfo}
- Recent Company Activities: ${recentActivities}
- Technologies Used: ${technologies}

YOUR PRODUCT/SERVICE:
${productDescription}

TASK:
Write a highly personalized cold email that:
1. Shows you researched their company (reference specific details from their website or activities)
2. Addresses a likely pain point for their role/industry
3. Clearly states your value proposition in one sentence
4. Includes a soft call-to-action (ask a question or suggest a brief call)
5. Is concise (100-150 words maximum)
6. Professional but conversational tone
7. NO generic templates, buzzwords, or obvious AI language
8. NO excessive flattery or exaggeration
9. Make it feel human and authentic

FORMAT YOUR RESPONSE EXACTLY AS:
Subject: [compelling subject line under 50 characters]

[Email body]

Best regards

OUTPUT ONLY THE SUBJECT AND EMAIL BODY AS SHOWN ABOVE, NOTHING ELSE.`;

    // Generate email using Groq API with retry logic
    const generateEmail = async () => {
      const completion = await client.chat.completions.create({
        messages: [{ role: 'user', content: prompt }],
        model: options.model || AI.DEFAULT_MODEL,
        temperature: options.temperature || AI.DEFAULT_TEMPERATURE,
        max_tokens: options.maxTokens || AI.MAX_TOKENS,
        top_p: 0.9,
        stream: false
      });

      return completion;
    };

    // Execute with retry logic
    const completion = await retryWithBackoff(
      generateEmail,
      AI.RETRY_ATTEMPTS,
      AI.RETRY_DELAY
    );

    const response = completion.choices[0]?.message?.content;

    if (!response) {
      throw new Error('Empty response from AI');
    }

    // Parse response
    const parsed = parseEmailResponse(response);

    logger.logEmail('email_generated', {
      leadId: lead._id,
      campaignId: campaign._id,
      model: options.model || AI.DEFAULT_MODEL,
      tokens: completion.usage?.total_tokens
    });

    return {
      subject: parsed.subject,
      body: parsed.body,
      generatedAt: new Date(),
      model: options.model || AI.DEFAULT_MODEL,
      tokens: completion.usage?.total_tokens || 0
    };

  } catch (error) {
    logger.error('AI email generation failed:', {
      error: error.message,
      leadId: lead?._id,
      campaignId: campaign?._id
    });

    throw new Error(`Failed to generate email: ${error.message}`);
  }
};

/**
 * Parse AI response to extract subject and body
 * @param {string} response - AI response text
 * @returns {Object} - { subject, body }
 */
const parseEmailResponse = (response) => {
  try {
    const lines = response.trim().split('\n');

    // Find subject line
    let subject = '';
    let bodyStartIndex = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      if (line.toLowerCase().startsWith('subject:')) {
        subject = line.replace(/^subject:\s*/i, '').trim();
        bodyStartIndex = i + 1;
        break;
      }
    }

    // If no subject found, use first line
    if (!subject && lines.length > 0) {
      subject = lines[0].trim();
      bodyStartIndex = 1;
    }

    // Extract body (skip empty lines after subject)
    let body = '';
    for (let i = bodyStartIndex; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line) {
        body += line + '\n';
      } else if (body) {
        // Keep empty lines in the middle of the body
        body += '\n';
      }
    }

    body = body.trim();

    // Remove "Best regards" or similar closings if AI added them
    body = body.replace(/\n+(Best regards|Best|Regards|Sincerely|Thanks|Thank you)\s*$/i, '');

    // Validate
    if (!subject) {
      subject = 'Quick question about ' + (lead?.company || 'your company');
    }

    if (!body) {
      throw new Error('Failed to extract email body from AI response');
    }

    // Ensure subject is not too long
    if (subject.length > 100) {
      subject = subject.substring(0, 97) + '...';
    }

    return { subject, body };

  } catch (error) {
    logger.error('Failed to parse AI response:', error);
    throw new Error('Failed to parse email content from AI response');
  }
};

/**
 * Generate follow-up email
 * @param {Object} lead - Lead object
 * @param {Object} campaign - Campaign object
 * @param {number} sequenceStep - Follow-up sequence number
 * @param {string} previousEmail - Previous email body
 * @returns {Promise<Object>} - { subject, body, generatedAt }
 */
const generateFollowUpEmail = async (lead, campaign, sequenceStep, previousEmail) => {
  try {
    const client = getGroqClient();

    if (!client) {
      throw new Error('Groq API client not initialized');
    }

    const { name, jobTitle, company } = lead;
    const { productDescription } = campaign;

    const prompt = `You are a B2B sales expert writing a follow-up email.

CONTEXT:
- This is follow-up email #${sequenceStep} in the sequence
- Prospect Name: ${name || 'N/A'}
- Job Title: ${jobTitle || 'N/A'}
- Company: ${company || 'N/A'}

PREVIOUS EMAIL SENT:
${previousEmail}

YOUR PRODUCT/SERVICE:
${productDescription}

TASK:
Write a brief follow-up email that:
1. References the previous email without being pushy
2. Adds new value or a different angle
3. Keeps it very short (50-80 words)
4. Ends with a clear, simple question
5. Feels casual and human, not salesy

FORMAT YOUR RESPONSE EXACTLY AS:
Subject: [subject line]

[Email body]

Best regards

OUTPUT ONLY THE SUBJECT AND EMAIL BODY, NOTHING ELSE.`;

    const completion = await client.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
      model: AI.DEFAULT_MODEL,
      temperature: 0.9, // Slightly higher for variety
      max_tokens: 400
    });

    const response = completion.choices[0]?.message?.content;

    if (!response) {
      throw new Error('Empty response from AI');
    }

    const parsed = parseEmailResponse(response);

    logger.logEmail('followup_generated', {
      leadId: lead._id,
      campaignId: campaign._id,
      sequenceStep
    });

    return {
      subject: parsed.subject,
      body: parsed.body,
      generatedAt: new Date(),
      sequenceStep
    };

  } catch (error) {
    logger.error('Follow-up generation failed:', error);
    throw new Error(`Failed to generate follow-up: ${error.message}`);
  }
};

/**
 * Batch generate emails for multiple leads
 * @param {Array} leads - Array of lead objects
 * @param {Object} campaign - Campaign object
 * @param {Object} options - Generation options
 * @returns {Promise<Array>} - Array of generated emails
 */
const batchGenerateEmails = async (leads, campaign, options = {}) => {
  const results = [];

  for (const lead of leads) {
    try {
      const email = await generatePersonalizedEmail(lead, campaign, options);
      results.push({
        leadId: lead._id,
        success: true,
        email
      });

      // Small delay between generations to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));

    } catch (error) {
      logger.error(`Failed to generate email for lead ${lead._id}:`, error);
      results.push({
        leadId: lead._id,
        success: false,
        error: error.message
      });
    }
  }

  return results;
};

module.exports = {
  generatePersonalizedEmail,
  generateFollowUpEmail,
  batchGenerateEmails,
  getGroqClient
};
