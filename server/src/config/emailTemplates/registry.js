const { buildResqEmail, escapeHtml } = require('./layout');
const { getSupportUrl } = require('./theme');
const { getFrontendUrl } = require('../frontendUrl');

const EMAIL_CATEGORIES = {
    ACCOUNT_SECURITY: 'account_security',
    BOOKINGS: 'bookings',
    PAYMENTS: 'payments',
    REPORTS_ENGAGEMENT: 'reports_engagement'
};

const formatGreeting = (name, fallback = 'there') => `Hi ${name || fallback}`;

/**
 * Central, segmented registry of all ResQ Health email templates.
 *
 * To adjust an email's copy, CTA, or rows, edit its entry here.
 * To override fields dynamically on a single send, pass `overrides` to `renderTemplate(key, data, overrides)`.
 * To add a new email type at runtime or in another module, call `registerTemplate(key, definition)`.
 */
const EMAIL_TEMPLATE_REGISTRY = {
    // =========================================================================
    // 1. ACCOUNT & SECURITY (noreply@resqhealth.africa)
    // =========================================================================
    'auth.otp_verification': {
        category: EMAIL_CATEGORIES.ACCOUNT_SECURITY,
        channel: 'noreply',
        illustration: 'security',
        description: 'Verification code (OTP) for email or phone verification.',
        subject: () => 'Verify your account · ResQ Health',
        build: ({ name, otp, expiresText = '10 minutes', purposeText }) => {
            const supportUrl = getSupportUrl();
            const safeSupport = escapeHtml(supportUrl);
            const greeting = name
                ? `${formatGreeting(name)}, enter the code below to verify your account.`
                : 'Enter the code below to verify your email address.';

            return {
                title: 'Verify your account',
                preheader: `Your ResQ verification code is ${otp}. Expires in ${expiresText}.`,
                eyebrow: 'Account security',
                headline: 'One more step.',
                illustration: 'security',
                introParagraphs: [purposeText || greeting],
                otpCode: String(otp || ''),
                otpNote: `Expires in <strong style="color:#141357;">${escapeHtml(expiresText)}</strong>. Please don&rsquo;t share it with anyone, ResQ will never ask for it.`,
                footerDividerHtml: `Didn&rsquo;t request this? You can safely ignore this email. If you&rsquo;re worried about your account, <a href="${safeSupport}" style="color:#1D74DC;text-decoration:underline;font-weight:600;">contact support</a>.`,
                footerReason: 'You received this email because an account action was requested with this address.'
            };
        }
    },

    'auth.password_reset': {
        category: EMAIL_CATEGORIES.ACCOUNT_SECURITY,
        channel: 'noreply',
        illustration: 'security',
        description: 'Password reset link for patients and providers.',
        subject: () => 'Reset your password · ResQ Health',
        build: ({ name, resetLink, expiresText = '1 hour' }) => {
            const supportUrl = getSupportUrl();
            const safeSupport = escapeHtml(supportUrl);
            const safeLink = escapeHtml(resetLink || '');

            return {
                title: 'Reset your password',
                preheader: `Reset your ResQ Health password. This link expires in ${expiresText}.`,
                eyebrow: 'Account security',
                headline: 'Reset your password.',
                illustration: 'security',
                introParagraphs: [
                    `${formatGreeting(name)}, we received a request to reset the password for your ResQ Health account.`,
                    `Click the button below to choose a new password. This link expires in ${expiresText}.`
                ],
                cta: {
                    label: 'Reset password',
                    url: resetLink
                },
                callout: {
                    title: 'Security tip.',
                    text: 'Never share your password or reset link with anyone. ResQ Health will never ask for your password.'
                },
                footerDividerHtml: `Button not working? Copy and paste this link into your browser:<br><a href="${safeLink}" style="color:#1D74DC;text-decoration:underline;word-break:break-all;">${safeLink}</a><br><br>Didn&rsquo;t request this? You can safely ignore this email or <a href="${safeSupport}" style="color:#1D74DC;text-decoration:underline;font-weight:600;">contact support</a>.`,
                footerReason: 'You received this email because a password reset was requested for your ResQ Health account.'
            };
        }
    },

    'auth.welcome': {
        category: EMAIL_CATEGORIES.ACCOUNT_SECURITY,
        channel: 'noreply',
        illustration: 'security',
        description: 'Welcome email sent after a new user completes onboarding.',
        subject: () => 'Welcome to ResQ Health',
        build: ({ name, ctaUrl }) => ({
            title: 'Welcome to ResQ Health',
            preheader: 'Your ResQ Health account is ready.',
            eyebrow: 'Welcome',
            headline: 'Welcome to ResQ.',
            illustration: 'security',
            introParagraphs: [
                `${formatGreeting(name)}, welcome to ResQ Health. Your account is ready and you can now search trusted providers, book appointments, and access your diagnostic reports in one place.`
            ],
            cta: {
                label: 'Go to your account',
                url: ctaUrl || getFrontendUrl()
            },
            footerReason: 'You received this email because you created a ResQ Health account.'
        })
    },

    // =========================================================================
    // 2. BOOKINGS & APPOINTMENTS (bookings@resqhealth.africa)
    // =========================================================================
    'booking.confirmed_patient': {
        category: EMAIL_CATEGORIES.BOOKINGS,
        channel: 'bookings',
        illustration: 'booking',
        description: 'Appointment confirmation sent to the patient.',
        subject: () => 'Booking confirmed · ResQ Health',
        build: ({ recipientName, serviceName, providerName, date, time, amount, reference, patientName, ctaUrl }) => {
            const detailRows = [
                ...(serviceName ? [{ label: 'Service', value: serviceName }] : []),
                { label: 'Provider', value: providerName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                ...(amount ? [{ label: 'Amount', value: amount }] : []),
                { label: 'Reference', value: reference },
                ...(patientName ? [{ label: 'Patient', value: patientName }] : [])
            ];

            return {
                title: 'Booking confirmed',
                preheader: `Your appointment on ${date} at ${time} is confirmed.`,
                eyebrow: 'Booking confirmed',
                headline: "You're all booked.",
                illustration: 'booking',
                introParagraphs: [
                    `${formatGreeting(recipientName, 'Valued Patient')}, your appointment is confirmed. Here are the details.`
                ],
                detailRows,
                cta: {
                    label: 'View booking',
                    url: ctaUrl || `${getFrontendUrl()}/booking-history`
                },
                footerReason: 'You received this email because you booked an appointment on ResQ Health.'
            };
        }
    },

    'booking.received_patient': {
        category: EMAIL_CATEGORIES.BOOKINGS,
        channel: 'bookings',
        illustration: 'booking',
        description: 'Pending booking acknowledgement sent to the patient while awaiting provider confirmation.',
        subject: () => 'Appointment Booking Received · ResQ Health',
        build: ({ recipientName, serviceName, providerName, date, time, amount, reference, patientName, ctaUrl }) => {
            const detailRows = [
                ...(serviceName ? [{ label: 'Service', value: serviceName }] : []),
                { label: 'Provider', value: providerName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                ...(amount ? [{ label: 'Amount', value: amount }] : []),
                { label: 'Status', value: 'Awaiting provider confirmation' },
                { label: 'Reference', value: reference },
                ...(patientName ? [{ label: 'Patient', value: patientName }] : [])
            ];

            return {
                title: 'Booking received',
                preheader: `Your appointment request for ${date} has been received.`,
                eyebrow: 'Booking received',
                headline: 'Booking received.',
                illustration: 'booking',
                introParagraphs: [
                    `${formatGreeting(recipientName, 'Valued Patient')}, thank you for booking with ResQ Health. Your request is awaiting confirmation from the provider.`
                ],
                detailRows,
                callout: {
                    title: 'What happens next.',
                    text: 'Once the provider confirms your slot, you will receive an update to complete payment and finalize your booking.'
                },
                cta: {
                    label: 'View booking',
                    url: ctaUrl || `${getFrontendUrl()}/booking-history`
                },
                footerReason: 'You received this email because you booked an appointment on ResQ Health.'
            };
        }
    },

    'booking.new_request_provider': {
        category: EMAIL_CATEGORIES.BOOKINGS,
        channel: 'bookings',
        illustration: 'booking',
        description: 'Alert sent to a provider when a new appointment request awaits approval.',
        subject: () => 'New Appointment Request · ResQ Health',
        build: ({ providerName, patientName, date, time, reference, ctaUrl }) => ({
            title: 'New appointment request',
            preheader: `${patientName} requested an appointment on ${date}.`,
            eyebrow: 'New booking request',
            headline: 'New request received.',
            illustration: 'booking',
            introParagraphs: [
                `${formatGreeting(providerName, 'Provider')}, ${patientName} has requested an appointment. Please review and confirm or decline it in your dashboard.`
            ],
            detailRows: [
                { label: 'Patient', value: patientName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                { label: 'Reference', value: reference }
            ],
            cta: {
                label: 'Review appointment',
                url: ctaUrl || `${getFrontendUrl()}/provider/appointments`
            },
            footerReason: 'You received this email because a patient requested an appointment with your ResQ Health provider account.'
        })
    },

    'booking.confirmed_provider': {
        category: EMAIL_CATEGORIES.BOOKINGS,
        channel: 'bookings',
        illustration: 'booking',
        description: 'Notification sent to a provider when a new appointment is confirmed.',
        subject: () => 'New Appointment Booked · ResQ Health',
        build: ({ providerName, patientName, date, time, reference, ctaUrl }) => ({
            title: 'New appointment booked',
            preheader: `New appointment booked by ${patientName} for ${date}.`,
            eyebrow: 'New booking',
            headline: 'New booking confirmed.',
            illustration: 'booking',
            introParagraphs: [
                `${formatGreeting(providerName, 'Provider')}, a new appointment has been booked with your clinic. Here are the details.`
            ],
            detailRows: [
                { label: 'Patient', value: patientName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                { label: 'Reference', value: reference }
            ],
            cta: {
                label: 'View in dashboard',
                url: ctaUrl || `${getFrontendUrl()}/provider/appointments`
            },
            footerReason: 'You received this email because a patient booked an appointment with your ResQ Health provider account.'
        })
    },

    'booking.rejected_patient': {
        category: EMAIL_CATEGORIES.BOOKINGS,
        channel: 'bookings',
        illustration: 'booking',
        description: 'Notification sent to a patient when a provider declines a booking request.',
        subject: () => 'Appointment Request Update · ResQ Health',
        build: ({ recipientName, providerName, date, time, reference, ctaUrl }) => ({
            title: 'Appointment request declined',
            preheader: `Your appointment request with ${providerName} on ${date} could not be confirmed.`,
            eyebrow: 'Booking update',
            headline: 'Request not confirmed.',
            illustration: 'booking',
            introParagraphs: [
                `${formatGreeting(recipientName, 'Valued Patient')}, your appointment request with ${providerName} could not be accepted for the selected time slot.`
            ],
            detailRows: [
                { label: 'Provider', value: providerName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                { label: 'Reference', value: reference }
            ],
            callout: {
                title: 'Need another time?',
                text: 'You can book a different time slot or choose another provider anytime on ResQ Health.'
            },
            cta: {
                label: 'Book another time',
                url: ctaUrl || `${getFrontendUrl()}/search`
            },
            footerReason: 'You received this email because of an appointment request on ResQ Health.'
        })
    },

    'booking.cancelled_patient': {
        category: EMAIL_CATEGORIES.BOOKINGS,
        channel: 'bookings',
        illustration: 'booking',
        description: 'Cancellation notice sent to the patient.',
        subject: () => 'Appointment Cancelled · ResQ Health',
        build: ({ recipientName, providerName, date, time, reference, cancelledBy, ctaUrl }) => ({
            title: 'Appointment cancelled',
            preheader: `Your appointment with ${providerName} on ${date} has been cancelled.`,
            eyebrow: 'Booking cancelled',
            headline: 'Appointment cancelled.',
            illustration: 'booking',
            introParagraphs: [
                `${formatGreeting(recipientName, 'Valued Patient')}, your appointment with ${providerName} has been cancelled${cancelledBy === 'provider' ? ' by the provider' : ''}.`
            ],
            detailRows: [
                { label: 'Provider', value: providerName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                { label: 'Reference', value: reference }
            ],
            cta: {
                label: 'Book a new appointment',
                url: ctaUrl || `${getFrontendUrl()}/search`
            },
            footerReason: 'You received this email because of an appointment on your ResQ Health account.'
        })
    },

    'booking.cancelled_provider': {
        category: EMAIL_CATEGORIES.BOOKINGS,
        channel: 'bookings',
        illustration: 'booking',
        description: 'Cancellation notice sent to the provider.',
        subject: () => 'Appointment Cancelled · ResQ Health',
        build: ({ providerName, patientName, date, time, reference, cancelledBy, ctaUrl }) => ({
            title: 'Appointment cancelled',
            preheader: `The appointment with ${patientName} on ${date} has been cancelled.`,
            eyebrow: 'Booking cancelled',
            headline: 'Appointment cancelled.',
            illustration: 'booking',
            introParagraphs: [
                `${formatGreeting(providerName, 'Provider')}, the appointment with ${patientName} has been cancelled${cancelledBy === 'patient' ? ' by the patient' : ''}.`
            ],
            detailRows: [
                { label: 'Patient', value: patientName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                { label: 'Reference', value: reference }
            ],
            cta: {
                label: 'View schedule',
                url: ctaUrl || `${getFrontendUrl()}/provider/calendar`
            },
            footerReason: 'You received this email because an appointment on your ResQ Health provider account was cancelled.'
        })
    },

    // =========================================================================
    // 3. PAYMENTS & RECEIPTS (bookings@resqhealth.africa)
    // =========================================================================
    'payment.received_patient': {
        category: EMAIL_CATEGORIES.PAYMENTS,
        channel: 'bookings',
        illustration: 'payment',
        description: 'Payment confirmation sent to the patient after successful checkout.',
        subject: () => 'Payment received · ResQ Health',
        build: ({ recipientName, amount, serviceName, providerName, appointmentSummary, paidDate, paymentMethod, reference, patientName, ctaUrl }) => {
            const detailRows = [
                { label: 'Service', value: serviceName },
                ...(providerName ? [{ label: 'Provider', value: providerName }] : []),
                ...(appointmentSummary ? [{ label: 'Appointment', value: appointmentSummary }] : []),
                { label: 'Date paid', value: paidDate },
                ...(paymentMethod ? [{ label: 'Payment method', value: paymentMethod }] : []),
                { label: 'Reference', value: reference },
                ...(patientName ? [{ label: 'Patient', value: patientName }] : [])
            ];

            return {
                title: 'Payment received',
                preheader: `We've received your payment of ${amount}. Your appointment is confirmed.`,
                eyebrow: 'Payment received',
                headline: 'Payment received.',
                illustration: 'payment',
                introParagraphs: [
                    `${formatGreeting(recipientName, 'Valued Patient')}, thank you for your payment. Your appointment is confirmed—keep this email for your records.`
                ],
                amountLabel: 'Amount paid',
                amountValue: amount,
                detailRows,
                callout: {
                    title: 'Before your visit.',
                    text: 'Please arrive 15 minutes early with a valid ID and your digital or printed payment receipt.'
                },
                cta: {
                    label: 'View booking',
                    url: ctaUrl || `${getFrontendUrl()}/booking-history`
                },
                footerReason: 'You received this email because a payment was made on your ResQ Health account.'
            };
        }
    },

    'payment.received_provider': {
        category: EMAIL_CATEGORIES.PAYMENTS,
        channel: 'bookings',
        illustration: 'payment',
        description: 'Payment confirmation sent to the provider when a patient pays for an appointment.',
        subject: ({ patientName }) => `Payment Received: Appointment with ${patientName || 'Patient'} · ResQ Health`,
        build: ({ providerName, amount, serviceName, patientName, patientEmail, patientPhone, date, time, ctaUrl }) => ({
            title: 'Payment received',
            preheader: `Payment of ${amount} received for ${patientName}'s appointment.`,
            eyebrow: 'Payment received',
            headline: 'Payment received.',
            illustration: 'payment',
            introParagraphs: [
                `${formatGreeting(providerName, 'Provider')}, payment has been completed for ${patientName}'s appointment.`
            ],
            amountLabel: 'Amount paid',
            amountValue: amount,
            detailRows: [
                { label: 'Service', value: serviceName },
                { label: 'Patient', value: patientName },
                { label: 'Patient email', value: patientEmail },
                { label: 'Patient phone', value: patientPhone },
                { label: 'Date', value: date },
                { label: 'Time', value: time }
            ],
            cta: {
                label: 'View in dashboard',
                url: ctaUrl || `${getFrontendUrl()}/provider/payments`
            },
            footerReason: 'You received this email because a payment was completed for your ResQ Health provider account.'
        })
    },

    'payment.failed_patient': {
        category: EMAIL_CATEGORIES.PAYMENTS,
        channel: 'bookings',
        illustration: 'payment',
        description: 'Failed payment alert sent to the patient with retry link.',
        subject: () => 'Payment Failed · ResQ Health',
        build: ({ recipientName, amount, serviceName, providerName, date, time, reason, reference, ctaUrl }) => ({
            title: 'Payment unsuccessful',
            preheader: `Your payment of ${amount} could not be processed.`,
            eyebrow: 'Payment unsuccessful',
            headline: 'Payment didn’t go through.',
            illustration: 'payment',
            introParagraphs: [
                `${formatGreeting(recipientName, 'Valued Patient')}, we couldn't process your payment for your upcoming appointment. You can retry payment anytime from your account.`
            ],
            amountLabel: 'Amount due',
            amountValue: amount,
            detailRows: [
                { label: 'Service', value: serviceName },
                { label: 'Provider', value: providerName },
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                { label: 'Reason', value: reason || 'Transaction declined' },
                { label: 'Reference', value: reference }
            ],
            cta: {
                label: 'Retry payment',
                url: ctaUrl || `${getFrontendUrl()}/booking-history`
            },
            footerReason: 'You received this email because a payment was attempted on your ResQ Health account.'
        })
    },

    'payment.receipt_attached': {
        category: EMAIL_CATEGORIES.PAYMENTS,
        channel: 'bookings',
        illustration: 'payment',
        description: 'Official PDF payment receipt email sent to the patient.',
        subject: () => 'Your Payment Receipt · ResQ Health',
        build: ({ recipientName, amount, date, reference, ctaUrl }) => ({
            title: 'Your payment receipt',
            preheader: `Your payment receipt for your appointment on ${date} is attached.`,
            eyebrow: 'Payment receipt',
            headline: 'Your receipt is attached.',
            illustration: 'payment',
            introParagraphs: [
                `${formatGreeting(recipientName, 'Valued Patient')}, thank you for your payment. Your official PDF receipt is attached to this email for your records.`
            ],
            amountLabel: amount ? 'Amount paid' : null,
            amountValue: amount || null,
            detailRows: [
                { label: 'Appointment date', value: date },
                { label: 'Reference', value: reference }
            ],
            cta: {
                label: 'View bookings',
                url: ctaUrl || `${getFrontendUrl()}/booking-history`
            },
            footerReason: 'You received this email because a payment was made on your ResQ Health account.'
        })
    },

    'payment.referral_required': {
        category: EMAIL_CATEGORIES.PAYMENTS,
        channel: 'bookings',
        illustration: 'payment',
        description: 'Payment-required notification for a clinician-referred appointment.',
        subject: () => 'Action Required: Complete Payment for Your Referral Appointment · ResQ Health',
        build: ({ recipientName, doctorName, doctorSpecialty, amount, serviceName, providerName, providerAddress, date, time, reference, paymentUrl }) => ({
            title: 'Payment required',
            preheader: `Dr. ${doctorName} booked an appointment for you. Complete payment of ${amount} to confirm.`,
            eyebrow: 'Clinical referral',
            headline: 'Complete your booking.',
            illustration: 'payment',
            introParagraphs: [
                `${formatGreeting(recipientName, 'Valued Patient')}, your clinician Dr. ${doctorName} (${doctorSpecialty}) scheduled an appointment for you on ResQ Health.`
            ],
            amountLabel: 'Amount due',
            amountValue: amount,
            detailRows: [
                { label: 'Referring doctor', value: `Dr. ${doctorName}` },
                { label: 'Service', value: serviceName },
                { label: 'Center', value: providerName },
                ...(providerAddress ? [{ label: 'Location', value: providerAddress }] : []),
                { label: 'Date', value: date },
                { label: 'Time', value: time },
                { label: 'Reference', value: reference }
            ],
            callout: {
                title: 'Slot on hold.',
                text: `This appointment has been reserved on your behalf, but payment of ${amount} is required to finalize and confirm your slot.`
            },
            cta: {
                label: `Pay for appointment (${amount})`,
                url: paymentUrl
            },
            footerReason: `You received this email regarding clinical referral #${reference} initiated by Dr. ${doctorName}.`
        })
    },

    // =========================================================================
    // 4. DIAGNOSTIC REPORTS & ENGAGEMENT (noreply@resqhealth.africa)
    // =========================================================================
    'report.ready_patient': {
        category: EMAIL_CATEGORIES.REPORTS_ENGAGEMENT,
        channel: 'noreply',
        illustration: 'report',
        description: 'Privacy-safe diagnostic report availability alert.',
        subject: () => 'Your diagnostic results are ready · ResQ Health',
        build: ({ recipientName, ctaUrl }) => ({
            title: 'Your results are ready',
            preheader: 'Your diagnostic report is ready to view securely in your ResQ account.',
            eyebrow: 'Diagnostic report',
            headline: 'Your results are ready.',
            illustration: 'report',
            introParagraphs: [
                `${formatGreeting(recipientName, 'Valued Patient')}, your diagnostic report is now available.`,
                'To protect your privacy, we don’t include any results in this email.'
            ],
            callout: {
                title: 'Secure access.',
                text: 'You’ll be asked to sign in to your ResQ account before you can open the report.'
            },
            cta: {
                label: 'View report securely',
                url: ctaUrl || `${getFrontendUrl()}/booking-history`
            },
            footerReason: 'You received this email because a diagnostic report was added to your ResQ Health account.'
        })
    },

    'engagement.exclusive_offers': {
        category: EMAIL_CATEGORIES.REPORTS_ENGAGEMENT,
        channel: 'noreply',
        illustration: 'report',
        description: 'Promotional / exclusive healthcare offers email.',
        subject: () => 'Exclusive Offers · ResQ Health',
        build: ({ recipientName, offerHtml, ctaUrl, ctaLabel = 'Explore ResQ Health' }) => ({
            title: 'Exclusive Offers',
            preheader: 'Special healthcare offers from ResQ Health.',
            eyebrow: 'Exclusive offers',
            headline: 'Care made easier.',
            illustration: 'report',
            introParagraphs: [
                `${formatGreeting(recipientName, 'Valued Customer')}, thank you for choosing ResQ Health. Here are your latest offers:`
            ],
            customBodyHtml: offerHtml || '',
            cta: {
                label: ctaLabel,
                url: ctaUrl || getFrontendUrl()
            },
            footerReason: 'You received this email because you subscribed to updates from ResQ Health.'
        })
    }
};

/**
 * Render any registered email template by key.
 * Supports dynamic `overrides` so subject, copy, blocks, or channel can be customized per send.
 */
const renderTemplate = (templateKey, data = {}, overrides = {}) => {
    const entry = EMAIL_TEMPLATE_REGISTRY[templateKey];
    if (!entry) {
        throw new Error(`Unknown email template key: "${templateKey}"`);
    }

    const builtConfig = entry.build(data || {});
    const { subject: subjectOverride, channel: channelOverride, ...layoutOverrides } = overrides || {};

    const finalConfig = {
        ...builtConfig,
        ...layoutOverrides
    };

    const { html, attachments } = buildResqEmail(finalConfig);
    const subject = subjectOverride
        || (typeof entry.subject === 'function' ? entry.subject(data || {}) : entry.subject);

    return {
        templateKey,
        category: entry.category,
        channel: channelOverride || entry.channel,
        subject,
        html,
        attachments
    };
};

/**
 * Register a new email template or override an existing one at runtime.
 */
const registerTemplate = (templateKey, definition) => {
    if (!templateKey || typeof definition !== 'object' || typeof definition.build !== 'function') {
        throw new Error('registerTemplate requires a templateKey and a definition with a build(data) function.');
    }
    EMAIL_TEMPLATE_REGISTRY[templateKey] = {
        category: definition.category || EMAIL_CATEGORIES.ACCOUNT_SECURITY,
        channel: definition.channel || 'noreply',
        illustration: definition.illustration || 'booking',
        description: definition.description || '',
        subject: definition.subject || (() => 'Notification · ResQ Health'),
        build: definition.build
    };
};

/**
 * Return all registered templates grouped by category for documentation, previews, or admin UIs.
 */
const listTemplates = () => {
    return Object.entries(EMAIL_TEMPLATE_REGISTRY).reduce((acc, [key, entry]) => {
        if (!acc[entry.category]) acc[entry.category] = [];
        acc[entry.category].push({
            key,
            channel: entry.channel,
            illustration: entry.illustration,
            description: entry.description
        });
        return acc;
    }, {});
};

module.exports = {
    EMAIL_CATEGORIES,
    EMAIL_TEMPLATE_REGISTRY,
    renderTemplate,
    registerTemplate,
    listTemplates
};
