// Email configuration and utility functions
const nodemailer = require('nodemailer');
const { getFrontendUrl } = require('./frontendUrl');

// Cache transporters per channel to reuse connections (connection pooling)
const cachedTransporters = {};

const EMAIL_CHANNELS = {
    NOREPLY: 'noreply',
    BOOKINGS: 'bookings'
};

/**
 * Resolve SMTP credentials and sender identity for a given email channel.
 * - 'noreply': Auth, OTP, password reset, promotional/system emails (noreply@resqhealth.africa)
 * - 'bookings': Appointment, booking, payment, and receipt emails (bookings@resqhealth.africa)
 */
const getChannelConfig = (channel = EMAIL_CHANNELS.NOREPLY) => {
    const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const smtpPort = parseInt(String(process.env.SMTP_PORT || '').trim(), 10) || 587;
    const useSecure = smtpPort === 465 || String(process.env.SMTP_SECURE || '').trim() === 'true';

    const defaultUser = (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim();
    const defaultPass = (process.env.SMTP_PASS || process.env.EMAIL_PASSWORD || '').trim();
    const defaultFrom = (process.env.EMAIL_FROM || defaultUser || '').trim();

    if (channel === EMAIL_CHANNELS.BOOKINGS) {
        const bookingsUser = (process.env.BOOKINGS_SMTP_USER || defaultUser || '').trim();
        const bookingsPass = (process.env.BOOKINGS_SMTP_PASS || defaultPass || '').trim();
        const bookingsFrom = (process.env.BOOKINGS_EMAIL_FROM || bookingsUser || '').trim();

        return {
            channel: EMAIL_CHANNELS.BOOKINGS,
            host: (process.env.BOOKINGS_SMTP_HOST || smtpHost).trim(),
            port: parseInt(String(process.env.BOOKINGS_SMTP_PORT || '').trim(), 10) || smtpPort,
            secure: process.env.BOOKINGS_SMTP_SECURE
                ? String(process.env.BOOKINGS_SMTP_SECURE).trim() === 'true'
                : useSecure,
            user: bookingsUser,
            pass: bookingsPass,
            fromEmail: bookingsFrom,
            fromName: 'ResQ Bookings'
        };
    }

    return {
        channel: EMAIL_CHANNELS.NOREPLY,
        host: smtpHost,
        port: smtpPort,
        secure: useSecure,
        user: defaultUser,
        pass: defaultPass,
        fromEmail: defaultFrom,
        fromName: 'ResQ Healthcare'
    };
};

// Create a transporter object for the requested channel using Zoho/SMTP or Gmail fallback
const createTransporter = (channel = EMAIL_CHANNELS.NOREPLY) => {
    const config = getChannelConfig(channel);

    // Return cached transporter if available and still valid
    if (cachedTransporters[config.channel]) {
        return cachedTransporters[config.channel];
    }

    // Check if required environment variables are set
    if (!config.user || !config.pass) {
        console.error(`[Email:${config.channel}] SMTP credentials are not set`);
        console.error('Email functionality will not work properly');
    }

    const transporterConfig = {
        host: config.host,
        port: config.port,
        secure: config.secure, // true for 465, false for other ports
        auth: {
            user: config.user,
            pass: config.pass
        },
        // Timeout settings (shorter on Vercel serverless to stay well within function limits)
        connectionTimeout: process.env.VERCEL ? 15000 : 60000,
        greetingTimeout: process.env.VERCEL ? 10000 : 30000,
        socketTimeout: process.env.VERCEL ? 15000 : 60000,
        // Disable connection pooling on Vercel serverless (frozen containers drop idle sockets)
        pool: !process.env.VERCEL,
        maxConnections: 5,
        maxMessages: 100,
        rateDelta: 1000,
        rateLimit: 5,
        tls: {
            rejectUnauthorized: false
        },
        // Retry settings
        retry: {
            attempts: 3, // Retry 3 times
            delay: 2000 // Wait 2 seconds between retries
        }
    };

    // If using Gmail service, use service instead of host
    if (config.host === 'smtp.gmail.com' && !process.env.SMTP_HOST) {
        transporterConfig.service = 'gmail';
        delete transporterConfig.host;
    }

    const transporter = nodemailer.createTransport(transporterConfig);
    cachedTransporters[config.channel] = transporter;

    // Handle transporter errors and reset cache
    transporter.on('error', (error) => {
        console.error(`[Email:${config.channel}] Transporter error:`, error);
        delete cachedTransporters[config.channel]; // Reset cache on error
    });

    return transporter;
};

/**
 * Send an email with retry logic
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} html - Email HTML content
 * @param {number|Object} retriesOrOptions - Retry count (default: 3) or options object { channel, retries }
 * @param {Object} maybeOptions - Optional { channel } when 4th arg is retry count
 * @returns {Promise} - Nodemailer send result
 */
const sendEmail = async (to, subject, html, retriesOrOptions = 3, maybeOptions = {}) => {
    const options = typeof retriesOrOptions === 'object' && retriesOrOptions !== null
        ? retriesOrOptions
        : maybeOptions;
    const maxRetries = typeof retriesOrOptions === 'number'
        ? retriesOrOptions
        : (options.retries || 3);
    const channel = options.channel || EMAIL_CHANNELS.NOREPLY;
    const config = getChannelConfig(channel);
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            // Reset cached transporter if previous attempt failed
            if (attempt > 1) {
                delete cachedTransporters[config.channel];
                await new Promise(resolve => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
            }

            const transporter = createTransporter(config.channel);

            const mailOptions = {
                from: `"${config.fromName}" <${config.fromEmail}>`,
                to,
                subject,
                html
            };

            const info = await transporter.sendMail(mailOptions);
            console.log(`[Email:${config.channel}] Sent: %s`, info.messageId);
            return info;
        } catch (error) {
            lastError = error;
            console.error(`[Email:${config.channel}] Error sending email (attempt ${attempt}/${maxRetries}):`, error.message);

            // Log specific error details for debugging
            if (error.code) {
                console.error('Error details:', {
                    code: error.code,
                    command: error.command,
                    responseCode: error.responseCode,
                    response: error.response
                });
            }

            // Don't retry on certain errors (authentication, invalid recipient, etc.)
            if (error.code === 'EAUTH' || error.code === 'EENVELOPE' || error.responseCode === 550) {
                throw error;
            }

            // If this is the last attempt, throw the error
            if (attempt === maxRetries) {
                throw error;
            }
        }
    }

    throw lastError || new Error('Failed to send email after multiple attempts');
};

/**
 * Send a plain text email with retry logic
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} text - Email plain text content
 * @param {Object} options - Optional { channel }
 * @returns {Promise} - Nodemailer send result
 */
const sendPlainTextEmail = async (to, subject, text, options = {}) => {
    const maxRetries = options.retries || 3;
    const channel = options.channel || EMAIL_CHANNELS.NOREPLY;
    const config = getChannelConfig(channel);
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            // Reset cached transporter if previous attempt failed
            if (attempt > 1) {
                delete cachedTransporters[config.channel];
                await new Promise(resolve => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
            }

            const transporter = createTransporter(config.channel);

            const mailOptions = {
                from: `"${config.fromName}" <${config.fromEmail}>`,
                to,
                subject,
                text
            };

            const info = await transporter.sendMail(mailOptions);
            console.log(`[Email:${config.channel}] Sent: %s`, info.messageId);
            return info;
        } catch (error) {
            lastError = error;
            console.error(`[Email:${config.channel}] Error sending email (attempt ${attempt}/${maxRetries}):`, error.message);

            // Log specific error details for debugging
            if (error.code) {
                console.error('Error details:', {
                    code: error.code,
                    command: error.command,
                    responseCode: error.responseCode,
                    response: error.response
                });
            }

            // Don't retry on certain errors
            if (error.code === 'EAUTH' || error.code === 'EENVELOPE' || error.responseCode === 550) {
                throw error;
            }

            // If this is the last attempt, throw the error
            if (attempt === maxRetries) {
                throw error;
            }
        }
    }

    throw lastError || new Error('Failed to send email after multiple attempts');
};

/**
 * Send OTP verification email
 * @param {string} to - Recipient email
 * @param {string} otp - OTP code
 * @param {string} providerName - Provider's name
 * @returns {Promise} - Email send result
 */
const sendOTPEmail = async (to, otp, providerName) => {
    const subject = 'Email Verification - Your OTP Code';
    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 5px;">
            <h2 style="color: #333333;">Email Verification</h2>
            <p>Hello ${providerName},</p>
            <p>Thank you for registering with our service. To complete your registration, please use the following OTP code:</p>
            <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; margin: 20px 0;">
                ${otp}
            </div>
            <p>This code is valid for 1 hour. If you did not request this OTP, please ignore this email.</p>
            <p>Best regards,<br>The ResQ Team</p>
        </div>
    `;

    return await sendEmail(to, subject, html, { channel: EMAIL_CHANNELS.NOREPLY });
};

/**
 * Generate a random 6-digit OTP
 * @returns {string} - 6-digit OTP
 */
const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

// Test the email configuration on startup (with timeout)
const testEmailConfiguration = async () => {
    const channelsToVerify = [EMAIL_CHANNELS.NOREPLY];
    if (process.env.BOOKINGS_SMTP_USER && process.env.BOOKINGS_SMTP_PASS) {
        channelsToVerify.push(EMAIL_CHANNELS.BOOKINGS);
    }

    for (const channel of channelsToVerify) {
        try {
            const transporter = createTransporter(channel);
            const verifyPromise = transporter.verify();
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Verification timeout')), 5000)
            );

            await Promise.race([verifyPromise, timeoutPromise]);
            console.log(`[Email:${channel}] Email server connection established successfully`);
        } catch (error) {
            if (error.message !== 'Verification timeout') {
                console.error(`[Email:${channel}] Email server connection failed:`, error.message);
            }
        }
    }
};

// Run the test if not in production (and don't block startup)
// Skip email verification in production to avoid startup delays
if (process.env.NODE_ENV !== 'production') {
    // Run asynchronously without blocking
    testEmailConfiguration().catch(() => {
        // Silently fail - email will be tested on first send
    });
}

/**
 * Send password reset email
 * @param {string} to - Recipient email
 * @param {string} resetToken - Password reset token
 * @param {string} userName - User's name
 * @param {string} resetUrl - Password reset URL (optional, defaults to frontend URL)
 * @returns {Promise} - Email send result
 */
const sendPasswordResetEmail = async (to, resetToken, userName, resetUrl = null, requestOrigin = null) => {
    let resetLink;

    // If resetUrl is explicitly provided, use it directly
    if (resetUrl) {
        resetLink = resetUrl;
    } else {
        const isProduction = process.env.NODE_ENV === 'production';
        const prodDomain = getFrontendUrl();

        let frontendUrl;

        if (isProduction) {
            // IN PRODUCTION: Strictly use the production domain and never localhost
            if (requestOrigin && !requestOrigin.includes('localhost') && !requestOrigin.includes('127.0.0.1')) {
                try {
                    frontendUrl = new URL(requestOrigin).origin;
                } catch (e) {
                    frontendUrl = prodDomain;
                }
            } else {
                frontendUrl = prodDomain;
            }
        } else {
            // IN DEVELOPMENT:
            // 1. If client request has an origin header (e.g. from Vite dev server or testing portal)
            if (requestOrigin) {
                try {
                    frontendUrl = new URL(requestOrigin).origin;
                } catch (e) {
                    // ignore parse error
                }
            }
            if (!frontendUrl) frontendUrl = getFrontendUrl();
            if (!frontendUrl) {
                frontendUrl = prodDomain;
            }
        }

        frontendUrl = frontendUrl.replace(/\/+$/, '');
        resetLink = `${frontendUrl}/reset-password?token=${resetToken}`;
    }

    // Log the URL being used (helpful for debugging and auditing)
    console.log(`[Password Reset Email] Mode: ${process.env.NODE_ENV || 'development'}`);
    console.log(`[Password Reset Email] Base URL: ${resetLink.split('/reset-password')[0]}`);
    console.log(`[Password Reset Email] Reset link: ${resetLink.substring(0, 65)}...`);

    const subject = 'Password Reset Request - ResQ Healthcare';
    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 5px;">
            <h2 style="color: #333333;">Password Reset Request</h2>
            <p>Hello ${userName},</p>
            <p>We received a request to reset your password for your ResQ Healthcare account.</p>
            <p>Click the button below to reset your password:</p>
            <div style="text-align: center; margin: 30px 0;">
                <a href="${resetLink}" style="background-color: #4CAF50; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Reset Password</a>
            </div>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #666; font-size: 12px;">${resetLink}</p>
            <p><strong>This link will expire in 1 hour.</strong></p>
            <p>If you did not request a password reset, please ignore this email. Your password will remain unchanged.</p>
            <p>For security reasons, if you continue to receive password reset emails you did not request, please contact our support team.</p>
            <p>Best regards,<br>The ResQ Healthcare Team</p>
        </div>
    `;

    return await sendEmail(to, subject, html, { channel: EMAIL_CHANNELS.NOREPLY });
};

/**
 * Send an email with attachment and retry logic
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} html - Email HTML content
 * @param {Object} attachment - Attachment object with filename and content (Buffer)
 * @param {Object} options - Optional { channel }
 * @returns {Promise} - Nodemailer send result
 */
const sendEmailWithAttachment = async (to, subject, html, attachment, options = {}) => {
    const maxRetries = options.retries || 3;
    const channel = options.channel || EMAIL_CHANNELS.NOREPLY;
    const config = getChannelConfig(channel);
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            // Reset cached transporter if previous attempt failed
            if (attempt > 1) {
                delete cachedTransporters[config.channel];
                await new Promise(resolve => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
            }

            const transporter = createTransporter(config.channel);

            const mailOptions = {
                from: `"${config.fromName}" <${config.fromEmail}>`,
                to,
                subject,
                html,
                attachments: [
                    {
                        filename: attachment.filename,
                        content: attachment.content
                    }
                ]
            };

            const info = await transporter.sendMail(mailOptions);
            console.log(`[Email:${config.channel}] Email with attachment sent: %s`, info.messageId);
            return info;
        } catch (error) {
            lastError = error;
            console.error(`[Email:${config.channel}] Error sending email with attachment (attempt ${attempt}/${maxRetries}):`, error.message);

            // Don't retry on certain errors
            if (error.code === 'EAUTH' || error.code === 'EENVELOPE' || error.responseCode === 550) {
                throw error;
            }

            // If this is the last attempt, throw the error
            if (attempt === maxRetries) {
                throw error;
            }
        }
    }

    throw lastError || new Error('Failed to send email after multiple attempts');
};

/**
 * Send exclusive offers email
 * @param {string} to - Recipient email
 * @param {string} userName - User's name (optional)
 * @param {string} offerBody - The body/content of the exclusive offer
 * @returns {Promise} - Email send result
 */
const sendExclusiveOffersEmail = async (to, userName = 'Valued Customer', offerBody = '') => {
    const subject = 'Exclusive Offers - ResQ Healthcare';

    // Default offer body if none provided
    const defaultOfferBody = `
        <h3 style="color: #4CAF50; margin-top: 20px;">🎉 Special Discounts Available!</h3>
        <p>We're excited to offer you exclusive deals on our healthcare services:</p>
        <ul style="line-height: 1.8;">
            <li><strong>20% OFF</strong> on all diagnostic services</li>
            <li><strong>15% OFF</strong> on specialist consultations</li>
            <li><strong>Free</strong> health check-up for new patients</li>
        </ul>
        <p>Don't miss out on these limited-time offers! Book your appointment today.</p>
    `;

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 5px; background-color: #ffffff;">
            <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #4CAF50; margin: 0;">ResQ Healthcare</h1>
                <p style="color: #666; margin: 5px 0;">Your Health, Our Priority</p>
            </div>
            
            <h2 style="color: #333333; border-bottom: 2px solid #4CAF50; padding-bottom: 10px;">Exclusive Offers Just For You!</h2>
            
            <p>Hello ${userName},</p>
            <p>Thank you for your interest in our exclusive offers. We're delighted to share special deals tailored just for you!</p>
            
            <div style="background-color: #f9f9f9; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #4CAF50;">
                ${offerBody || defaultOfferBody}
            </div>
            
            <div style="text-align: center; margin: 30px 0;">
                <a href="${getFrontendUrl()}" style="background-color: #4CAF50; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">View Offers & Book Now</a>
            </div>
            
            <p style="color: #666; font-size: 12px; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0;">
                <strong>Terms & Conditions:</strong><br>
                Offers are subject to availability and may vary by location. Some restrictions may apply. 
                Please contact us for more details about these exclusive offers.
            </p>
            
            <p style="color: #666; font-size: 12px; margin-top: 20px;">
                If you have any questions, feel free to reach out to our support team.<br>
                Best regards,<br>
                <strong>The ResQ Healthcare Team</strong>
            </p>
        </div>
    `;

    return await sendEmail(to, subject, html, { channel: EMAIL_CHANNELS.NOREPLY });
};

module.exports = {
    EMAIL_CHANNELS,
    sendEmail,
    sendPlainTextEmail,
    sendOTPEmail,
    sendPasswordResetEmail,
    sendEmailWithAttachment,
    generateOTP,
    sendExclusiveOffersEmail
}; 