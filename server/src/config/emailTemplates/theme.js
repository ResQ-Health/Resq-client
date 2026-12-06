const { getFrontendUrl } = require('../frontendUrl');
const { getAssetBuffer } = require('./assets');

/**
 * Central brand & visual tokens for ResQ Email Kit (Direction 03 · "The Friendly Healthcare").
 * Edit values here to update every email across the entire platform at once.
 */
const EMAIL_THEME = {
    brandName: 'ResQ Health',
    tagline: 'Here for your health.',
    colors: {
        canvasBg: '#F3F5FA',
        cardBg: '#FFFFFF',
        heroBg: '#E8F5FB',
        detailCardBg: '#F3F5FA',
        calloutBg: '#E8F5FB',
        calloutBorder: '#24A0E3',
        navy: '#181962',
        bodyText: '#4A4B6A',
        mutedText: '#5D5F7E',
        border: '#E3E6F0',
        link: '#1C79D7',
        buttonBg: '#181962',
        buttonText: '#FFFFFF'
    },
    fonts: {
        display: "Coolvetica,'Helvetica Neue',Helvetica,Arial,sans-serif",
        body: "Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif",
        mono: "'Courier New',Courier,monospace"
    },
    bottomBar: [
        { width: '14%', color: '#742FC0' },
        { width: '14%', color: '#B44FD5' },
        { width: '14%', color: '#F998FF' },
        { width: '16%', color: '#1C79D7' },
        { width: '14%', color: '#24A0E3' },
        { width: '14%', color: '#42A8F7' },
        { width: '14%', color: '#59EBE9' }
    ],
    illustrations: {
        booking: { file: 'booking.png', publicName: 'hero-booking@2x.png' },
        security: { file: 'security.png', publicName: 'hero-verification@2x.png' },
        payment: { file: 'payment.png', publicName: 'hero-payment@2x.png' },
        report: { file: 'report.png', publicName: 'hero-report@2x.png' }
    },
    logo: {
        file: 'logo.png',
        publicName: 'resq-logo@2x.png'
    }
};

const getSupportUrl = () => {
    const base = (getFrontendUrl() || 'https://resqhealth.africa').replace(/\/+$/, '');
    return `${base}/support`;
};

/**
 * Resolve logo & illustration sources.
 * - If EMAIL_ASSET_BASE_URL is set (e.g. https://resqhealth.africa/email-assets/), uses hosted URLs.
 * - Otherwise embeds PNGs as inline CID attachments (works everywhere including Gmail, Zoho, Outlook, staging).
 */
const resolveAssets = (illustrationKey = 'booking') => {
    const assetBase = (process.env.EMAIL_ASSET_BASE_URL || '').trim();
    const illus = EMAIL_THEME.illustrations[illustrationKey] || EMAIL_THEME.illustrations.booking;

    if (assetBase) {
        const normalizedBase = assetBase.endsWith('/') ? assetBase : `${assetBase}/`;
        return {
            logoSrc: `${normalizedBase}${EMAIL_THEME.logo.publicName}`,
            illusSrc: `${normalizedBase}${illus.publicName}`,
            attachments: []
        };
    }

    const attachments = [];
    const logoBuffer = getAssetBuffer('logo');
    if (logoBuffer) {
        attachments.push({
            filename: 'resq-logo.png',
            content: logoBuffer,
            contentType: 'image/png',
            cid: 'resq-logo',
            contentDisposition: 'inline'
        });
    }

    const illusKey = EMAIL_THEME.illustrations[illustrationKey] ? illustrationKey : 'booking';
    const illusBuffer = getAssetBuffer(illusKey);
    if (illusBuffer) {
        attachments.push({
            filename: illus.file,
            content: illusBuffer,
            contentType: 'image/png',
            cid: 'resq-illus',
            contentDisposition: 'inline'
        });
    }

    return {
        logoSrc: 'cid:resq-logo',
        illusSrc: 'cid:resq-illus',
        attachments
    };
};

module.exports = {
    EMAIL_THEME,
    getSupportUrl,
    resolveAssets
};
