const path = require('path');
const fs = require('fs');
const { getFrontendUrl } = require('./frontendUrl');

const ASSETS_DIR = path.join(__dirname, '..', 'assets', 'email');

const ILLUSTRATIONS = {
    booking: 'booking.png',
    security: 'security.png',
    payment: 'payment.png',
    report: 'report.png'
};

const escapeHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const getInlineAttachments = (illustration = 'booking') => {
    const attachments = [];
    const logoPath = path.join(ASSETS_DIR, 'logo.png');
    if (fs.existsSync(logoPath)) {
        attachments.push({
            filename: 'resq-logo.png',
            path: logoPath,
            cid: 'resq-logo',
            contentDisposition: 'inline'
        });
    }

    const illusFile = ILLUSTRATIONS[illustration] || ILLUSTRATIONS.booking;
    const illusPath = path.join(ASSETS_DIR, illusFile);
    if (fs.existsSync(illusPath)) {
        attachments.push({
            filename: illusFile,
            path: illusPath,
            cid: 'resq-illus',
            contentDisposition: 'inline'
        });
    }

    return attachments;
};

const getSupportUrl = () => {
    const base = (getFrontendUrl() || 'https://resqhealth.africa').replace(/\/+$/, '');
    return `${base}/support`;
};

/**
 * Render a ResQ Health branded HTML email using Direction 03 ("The Friendly Healthcare").
 * Returns { html, attachments } with inline CID logo and illustration attachments.
 */
const buildResqEmail = ({
    title = 'ResQ Health',
    preheader = '',
    eyebrow = 'ResQ Health',
    headline = 'Here for your health.',
    illustration = 'booking',
    introParagraphs = [],
    otpCode = null,
    otpNote = null,
    amountLabel = null,
    amountValue = null,
    detailRows = [],
    callout = null,
    customBodyHtml = null,
    cta = null,
    footerDividerHtml = null,
    footerReason = 'You received this email because of activity on your ResQ Health account.'
}) => {
    const supportUrl = getSupportUrl();
    const year = new Date().getFullYear();

    const introHtml = introParagraphs.length > 0
        ? `<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:32px 40px 0;">${introParagraphs
            .map((p, idx) => `<p style="margin:${idx === 0 ? '0' : '14px 0 0'};font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:26px;font-weight:500;color:#4A4B6A;max-width:440px;">${escapeHtml(p)}</p>`)
            .join('')}</td></tr>`
        : '';

    const otpHtml = otpCode
        ? `<tr><td class="px" align="center" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:28px 40px 0;"><p class="code" style="margin:0;font-family:'Courier New',Courier,monospace;font-size:50px;line-height:58px;font-weight:700;letter-spacing:14px;color:#181962;">${escapeHtml(otpCode)}</p>${
            otpNote
                ? `<p style="margin:10px 0 0;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;font-weight:500;color:#4A4B6A;">${otpNote}</p>`
                : ''
        }</td></tr>`
        : '';

    const amountHtml = amountValue
        ? `<tr><td class="px" align="center" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:28px 40px 0;"><p style="margin:0 0 6px;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:16px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:#5D5F7E;">${escapeHtml(amountLabel || 'Amount')}</p><p class="amount" style="margin:0;font-family:Coolvetica,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:48px;line-height:56px;font-weight:700;letter-spacing:-0.5px;color:#181962;">${escapeHtml(amountValue)}</p></td></tr>`
        : '';

    const validRows = (detailRows || []).filter((row) => row && row.label && row.value !== undefined && row.value !== null && String(row.value).trim() !== '');
    const detailsHtml = validRows.length > 0
        ? `<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:28px 40px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#F3F5FA" style="background-color:#F3F5FA;border-radius:12px;padding:6px 24px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${validRows
            .map((row, idx) => {
                const border = idx === 0 ? '' : 'border-top:1px solid #E3E6F0;';
                return `<tr><td class="il" width="38%" valign="top" style="${border}padding:14px 12px 14px 0;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;line-height:20px;font-weight:500;color:#5D5F7E;">${escapeHtml(row.label)}</td><td valign="top" style="${border}padding:14px 0;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;line-height:20px;font-weight:600;color:#181962;">${escapeHtml(row.value)}</td></tr>`;
            })
            .join('')}</table></td></tr></table></td></tr>`
        : '';

    const calloutHtml = callout
        ? `<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:24px 40px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#E8F5FB" style="background-color:#E8F5FB;border-left:4px solid #24A0E3;border-radius:8px;padding:16px 20px;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;font-weight:500;color:#4A4B6A;">${
            callout.title ? `<strong style="color:#181962;">${escapeHtml(callout.title)}</strong> ` : ''
        }${escapeHtml(callout.text)}</td></tr></table></td></tr>`
        : '';

    const customHtml = customBodyHtml
        ? `<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:24px 40px 0;"><div style="font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;font-weight:500;color:#4A4B6A;">${customBodyHtml}</div></td></tr>`
        : '';

    const ctaHtml = cta && cta.label && cta.url
        ? `<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:28px 40px 0;"><table role="presentation" cellspacing="0" cellpadding="0" border="0" class="btn-table"><tr><td align="center" bgcolor="#181962" style="background-color:#181962;border-radius:8px;"><a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:16px 32px;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:20px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">${escapeHtml(cta.label)}</a></td></tr></table></td></tr>`
        : '';

    const dividerHtml = footerDividerHtml
        ? `<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:30px 40px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="border-top:1px solid #E3E6F0;padding-top:22px;"><p style="margin:0;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;font-weight:500;color:#4A4B6A;">${footerDividerHtml}</p></td></tr></table></td></tr>`
        : '';

    const html = `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)} &middot; ResQ Health</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style>table,td,div,p,a,h1{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  :root { color-scheme: light only; supported-color-schemes: light; }
  body { margin:0; padding:0; width:100%; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
  table { border-collapse:collapse; mso-table-lspace:0; mso-table-rspace:0; }
  img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; display:block; }
  a { color:#1C79D7; }
  @media only screen and (max-width:620px) {
    .container { width:100% !important; }
    .px { padding-left:24px !important; padding-right:24px !important; }
    .px-hero { padding-left:12px !important; padding-right:12px !important; }
    .hero-pad { padding:28px 22px !important; }
    .illus, .illus img { width:96px !important; height:96px !important; }
    .illus-cell { width:96px !important; }
    .headline { font-size:34px !important; line-height:40px !important; max-width:none !important; }
    .code { font-size:38px !important; letter-spacing:8px !important; }
    .amount { font-size:40px !important; line-height:48px !important; }
    .btn-table { width:100% !important; }
    .il { width:42% !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F3F5FA;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader || headline)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F3F5FA" style="background-color:#F3F5FA;">
<tr><td align="center" style="padding:32px 12px 0;">
<!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" class="container" style="width:600px;max-width:600px;">
<tr><td class="px" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:36px 40px 24px;"><img src="cid:resq-logo" width="180" height="63" alt="ResQ Health" style="display:block;width:180px;height:auto;"></td></tr>
<tr><td class="px-hero" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:0 24px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td class="hero-pad" bgcolor="#E8F5FB" style="background-color:#E8F5FB;border-radius:12px;padding:44px 32px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td valign="middle">
<p style="margin:0 0 12px;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:16px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#181962;">${escapeHtml(eyebrow)}</p>
<h1 class="headline" style="margin:0;font-family:Coolvetica,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:44px;line-height:50px;font-weight:700;letter-spacing:-0.5px;color:#181962;max-width:300px;">${escapeHtml(headline)}</h1>
</td>
<td class="illus-cell" width="160" valign="middle" align="right" style="width:160px;padding-left:12px;">
<img class="illus" src="cid:resq-illus" width="160" height="160" alt="" role="presentation" style="display:block;width:160px;height:160px;">
</td></tr></table></td></tr></table></td></tr>
${introHtml}
${otpHtml}
${amountHtml}
${detailsHtml}
${calloutHtml}
${customHtml}
${ctaHtml}
${dividerHtml}
<tr><td bgcolor="#FFFFFF" style="background-color:#FFFFFF;font-size:0;line-height:0;height:40px;">&nbsp;</td></tr>
<tr><td class="px" bgcolor="#F3F5FA" style="background-color:#F3F5FA;padding:30px 40px 34px;border-top:1px solid #E3E6F0;">
<p style="margin:0 0 6px;font-family:Coolvetica,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:20px;line-height:26px;font-weight:700;color:#181962;">Here for your health.</p>
<p style="margin:0;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:20px;font-weight:500;color:#5D5F7E;">ResQ Health &nbsp;&middot;&nbsp; <a href="${escapeHtml(supportUrl)}" style="color:#1C79D7;text-decoration:underline;">Help &amp; Support</a><br>&copy; ${year} ResQ Health. ${escapeHtml(footerReason)}</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
<tr><td style="font-size:0;line-height:0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="6" width="14%" bgcolor="#742FC0" style="height:6px;font-size:0;line-height:0;">&nbsp;</td><td height="6" width="14%" bgcolor="#B44FD5" style="height:6px;font-size:0;line-height:0;">&nbsp;</td><td height="6" width="14%" bgcolor="#F998FF" style="height:6px;font-size:0;line-height:0;">&nbsp;</td><td height="6" width="16%" bgcolor="#1C79D7" style="height:6px;font-size:0;line-height:0;">&nbsp;</td><td height="6" width="14%" bgcolor="#24A0E3" style="height:6px;font-size:0;line-height:0;">&nbsp;</td><td height="6" width="14%" bgcolor="#42A8F7" style="height:6px;font-size:0;line-height:0;">&nbsp;</td><td height="6" width="14%" bgcolor="#59EBE9" style="height:6px;font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>
</table>
</body>
</html>`;

    return {
        html,
        attachments: getInlineAttachments(illustration)
    };
};

const renderOtpEmail = ({ name, otp, expiresText = '1 hour' }) => {
    const supportUrl = getSupportUrl();
    const greeting = name ? `Hi ${name}, enter the code below to verify your account.` : 'Enter the code below to verify your account.';
    return buildResqEmail({
        title: 'Verify your account',
        preheader: `Your ResQ verification code is ${otp}. It expires in ${expiresText}.`,
        eyebrow: 'Account security',
        headline: 'One more step.',
        illustration: 'security',
        introParagraphs: [greeting],
        otpCode: otp,
        otpNote: `Expires in <strong>${escapeHtml(expiresText)}</strong>. Please don&rsquo;t share it with anyone, ResQ will never ask for it.`,
        footerDividerHtml: `Didn&rsquo;t request this? You can safely ignore this email. If you&rsquo;re worried about your account, <a href="${escapeHtml(supportUrl)}" style="color:#1C79D7;font-weight:600;text-decoration:underline;">contact support</a>.`,
        footerReason: 'You received this email because an account action was requested with this address.'
    });
};

const renderPasswordResetEmail = ({ name, resetLink }) => {
    const supportUrl = getSupportUrl();
    const greeting = name
        ? `Hi ${name}, we received a request to reset your ResQ Health password.`
        : 'We received a request to reset your ResQ Health password.';
    return buildResqEmail({
        title: 'Reset your password',
        preheader: 'Reset your ResQ Health password. This link expires in 1 hour.',
        eyebrow: 'Account security',
        headline: 'Reset your password.',
        illustration: 'security',
        introParagraphs: [greeting, 'Click the button below to choose a new password. This link expires in 1 hour.'],
        cta: {
            label: 'Reset password',
            url: resetLink
        },
        footerDividerHtml: `If the button doesn&rsquo;t work, copy and paste this link into your browser:<br><a href="${escapeHtml(resetLink)}" style="color:#1C79D7;word-break:break-all;">${escapeHtml(resetLink)}</a><br><br>Didn&rsquo;t request this? You can safely ignore this email or <a href="${escapeHtml(supportUrl)}" style="color:#1C79D7;font-weight:600;text-decoration:underline;">contact support</a>.`,
        footerReason: 'You received this email because a password reset was requested for your ResQ Health account.'
    });
};

const renderBookingEmail = ({
    title = 'Booking update',
    preheader,
    eyebrow = 'Booking confirmed',
    headline = "You're all booked.",
    introParagraphs = [],
    detailRows = [],
    callout = null,
    cta = null,
    footerReason = 'You received this email because you booked an appointment on ResQ Health.'
}) => buildResqEmail({
    title,
    preheader,
    eyebrow,
    headline,
    illustration: 'booking',
    introParagraphs,
    detailRows,
    callout,
    cta,
    footerReason
});

const renderPaymentEmail = ({
    title = 'Payment received',
    preheader,
    eyebrow = 'Payment received',
    headline = 'Payment received.',
    introParagraphs = [],
    amountLabel = 'Amount paid',
    amountValue = null,
    detailRows = [],
    callout = null,
    cta = null,
    footerReason = 'You received this email because a payment was made on your ResQ Health account.'
}) => buildResqEmail({
    title,
    preheader,
    eyebrow,
    headline,
    illustration: 'payment',
    introParagraphs,
    amountLabel,
    amountValue,
    detailRows,
    callout,
    cta,
    footerReason
});

const renderReportEmail = ({
    title = 'Your report is ready',
    preheader = 'Your diagnostic report is ready. Sign in to view it securely.',
    eyebrow = 'Diagnostic report',
    headline = 'Your results are ready.',
    introParagraphs = [],
    callout = {
        title: 'Secure access.',
        text: "You'll be asked to sign in to your ResQ account before you can open the report."
    },
    cta = null,
    footerReason = 'You received this email because a diagnostic report was added to your ResQ Health account.'
}) => buildResqEmail({
    title,
    preheader,
    eyebrow,
    headline,
    illustration: 'report',
    introParagraphs,
    callout,
    cta,
    footerReason
});

const renderOffersEmail = ({ name = 'Valued Customer', offerHtml = '', ctaUrl }) => buildResqEmail({
    title: 'Exclusive offers',
    preheader: 'Special healthcare offers available for you on ResQ Health.',
    eyebrow: 'Exclusive offers',
    headline: 'Special offers for you.',
    illustration: 'booking',
    introParagraphs: [`Hi ${name}, we're delighted to share special deals tailored for you on ResQ Health.`],
    customBodyHtml: offerHtml || `<p style="margin:0 0 10px;">Enjoy exclusive savings on diagnostic services and consultations:</p><ul style="margin:0;padding-left:20px;line-height:26px;"><li><strong>20% OFF</strong> on diagnostic services</li><li><strong>15% OFF</strong> on specialist consultations</li><li><strong>Free</strong> health check-up for new patients</li></ul>`,
    cta: {
        label: 'View offers & book now',
        url: ctaUrl || getFrontendUrl()
    },
    footerReason: 'You received this email because you subscribed to ResQ Health offers.'
});

module.exports = {
    buildResqEmail,
    renderOtpEmail,
    renderPasswordResetEmail,
    renderBookingEmail,
    renderPaymentEmail,
    renderReportEmail,
    renderOffersEmail
};
