const { EMAIL_THEME, getSupportUrl, resolveAssets } = require('./theme');
const { buildResqEmail, escapeHtml } = require('./layout');
const {
    EMAIL_CATEGORIES,
    EMAIL_TEMPLATE_REGISTRY,
    renderTemplate,
    registerTemplate,
    listTemplates
} = require('./registry');

// Backwards-compatible convenience helpers
const renderOtpEmail = ({ name, otp, expiresText = '10 minutes', purposeText } = {}) =>
    renderTemplate('auth.otp_verification', { name, otp, expiresText, purposeText });

const renderPasswordResetEmail = ({ name, resetLink, expiresText = '1 hour' } = {}) =>
    renderTemplate('auth.password_reset', { name, resetLink, expiresText });

const renderBookingEmail = (options = {}) =>
    buildResqEmail({
        illustration: 'booking',
        footerReason: 'You received this email because you booked an appointment on ResQ Health.',
        ...options
    });

const renderPaymentEmail = (options = {}) =>
    buildResqEmail({
        illustration: 'payment',
        footerReason: 'You received this email because a payment was made on your ResQ Health account.',
        ...options
    });

const renderReportEmail = ({ name, ctaUrl } = {}) =>
    renderTemplate('report.ready_patient', { recipientName: name, ctaUrl });

const renderOffersEmail = ({ name, offerHtml, ctaUrl } = {}) =>
    renderTemplate('engagement.exclusive_offers', { recipientName: name, offerHtml, ctaUrl });

module.exports = {
    // Theme & layout primitives (for customisation & new templates)
    EMAIL_THEME,
    EMAIL_CATEGORIES,
    EMAIL_TEMPLATE_REGISTRY,
    getSupportUrl,
    resolveAssets,
    escapeHtml,
    buildResqEmail,

    // Registry API
    renderTemplate,
    registerTemplate,
    listTemplates,

    // Convenience helpers
    renderOtpEmail,
    renderPasswordResetEmail,
    renderBookingEmail,
    renderPaymentEmail,
    renderReportEmail,
    renderOffersEmail
};
