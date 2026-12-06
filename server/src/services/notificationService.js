// src/services/notificationService.js

const {
    EMAIL_CHANNELS,
    sendEmail: baseSendEmail,
    sendEmailWithAttachment: baseSendEmailWithAttachment
} = require('../config/email');
const {
    renderBookingEmail,
    renderPaymentEmail
} = require('../config/emailTemplates');
const { getFrontendUrl } = require('../config/frontendUrl');

// All appointment, booking, payment, and receipt emails use the bookings mailbox
const sendBookingHtmlEmail = (to, subject, { html, attachments }) =>
    baseSendEmail(to, subject, html, {
        channel: EMAIL_CHANNELS.BOOKINGS,
        attachments
    });

const sendBookingEmailWithAttachment = (to, subject, { html, attachments }, pdfAttachment) =>
    baseSendEmailWithAttachment(to, subject, html, pdfAttachment, {
        channel: EMAIL_CHANNELS.BOOKINGS,
        attachments
    });

const formatDate = (dateValue) =>
    new Date(dateValue).toLocaleDateString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });

const formatNaira = (amount) =>
    new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN'
    }).format(Number(amount || 0));

const getBookingTime = (appointment) => {
    if (appointment?.start_time && appointment?.end_time) {
        return `${appointment.start_time} - ${appointment.end_time} (WAT)`;
    }
    return appointment?.start_time || 'Scheduled time';
};

// From appointmentController.js
async function sendPendingAppointmentNotification(patient, provider, appointment) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const frontendUrl = getFrontendUrl();

        if (provider.work_email && provider.notification_settings?.email) {
            const template = renderBookingEmail({
                title: 'New appointment request',
                preheader: `${patient.full_name} requested an appointment on ${appointmentDate}.`,
                eyebrow: 'New booking request',
                headline: 'New request received.',
                introParagraphs: [
                    `Hi ${provider.provider_name}, ${patient.full_name} has requested an appointment. Please review and confirm or decline it in your dashboard.`
                ],
                detailRows: [
                    { label: 'Patient', value: patient.full_name },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) },
                    { label: 'Reference', value: appointment.id }
                ],
                cta: {
                    label: 'Review appointment',
                    url: `${frontendUrl}/provider/appointments`
                },
                footerReason: 'You received this email because a patient requested an appointment with your ResQ Health provider account.'
            });

            await sendBookingHtmlEmail(
                provider.work_email,
                'New Appointment Request · ResQ Health',
                template
            );
        }
    } catch (error) {
        console.error('Error sending pending appointment notification:', error);
    }
}

async function sendRejectionNotification(patient, provider, appointment) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const frontendUrl = getFrontendUrl();

        if (patient.email) {
            const template = renderBookingEmail({
                title: 'Appointment request declined',
                preheader: `Your appointment request with ${provider.provider_name} on ${appointmentDate} could not be confirmed.`,
                eyebrow: 'Booking update',
                headline: 'Request not confirmed.',
                introParagraphs: [
                    `Hi ${patient.full_name}, your appointment request with ${provider.provider_name} could not be accepted for the selected time slot.`
                ],
                detailRows: [
                    { label: 'Provider', value: provider.provider_name },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) },
                    { label: 'Reference', value: appointment.id }
                ],
                callout: {
                    title: 'Need another time?',
                    text: 'You can book a different time slot or choose another provider anytime on ResQ Health.'
                },
                cta: {
                    label: 'Book another time',
                    url: `${frontendUrl}/search`
                },
                footerReason: 'You received this email because of an appointment request on ResQ Health.'
            });

            await sendBookingHtmlEmail(
                patient.email,
                'Appointment Request Update · ResQ Health',
                template
            );
        }
    } catch (error) {
        console.error('Error sending rejection notification:', error);
    }
}

async function sendAppointmentNotifications(patient, provider, appointment) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const frontendUrl = getFrontendUrl();

        if (patient.email) {
            const patientTemplate = renderBookingEmail({
                title: 'Booking confirmed',
                preheader: `Your appointment on ${appointmentDate} at ${appointment.start_time} is confirmed.`,
                eyebrow: 'Booking confirmed',
                headline: "You're all booked.",
                introParagraphs: [
                    `Hi ${patient.full_name}, your appointment is confirmed. Here are the details.`
                ],
                detailRows: [
                    { label: 'Provider', value: provider.provider_name },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) },
                    { label: 'Reference', value: appointment.id }
                ],
                cta: {
                    label: 'View booking',
                    url: `${frontendUrl}/booking-history`
                }
            });

            await sendBookingHtmlEmail(
                patient.email,
                'Booking confirmed · ResQ Health',
                patientTemplate
            );
        }

        if (provider.work_email && provider.notification_settings?.email) {
            const providerTemplate = renderBookingEmail({
                title: 'New appointment booked',
                preheader: `New appointment booked by ${patient.full_name} for ${appointmentDate}.`,
                eyebrow: 'New booking',
                headline: 'New booking confirmed.',
                introParagraphs: [
                    `Hi ${provider.provider_name}, a new appointment has been booked with your clinic. Here are the details.`
                ],
                detailRows: [
                    { label: 'Patient', value: patient.full_name },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) },
                    { label: 'Reference', value: appointment.id }
                ],
                cta: {
                    label: 'View in dashboard',
                    url: `${frontendUrl}/provider/appointments`
                },
                footerReason: 'You received this email because a patient booked an appointment with your ResQ Health provider account.'
            });

            await sendBookingHtmlEmail(
                provider.work_email,
                'New Appointment Booked · ResQ Health',
                providerTemplate
            );
        }
    } catch (error) {
        console.error('Error sending notifications:', error);
    }
}

async function sendCancellationNotifications(patient, provider, appointment, cancelledBy) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const frontendUrl = getFrontendUrl();

        if (patient.email) {
            const patientTemplate = renderBookingEmail({
                title: 'Appointment cancelled',
                preheader: `Your appointment with ${provider.provider_name} on ${appointmentDate} has been cancelled.`,
                eyebrow: 'Booking cancelled',
                headline: 'Appointment cancelled.',
                introParagraphs: [
                    `Hi ${patient.full_name}, your appointment with ${provider.provider_name} has been cancelled${cancelledBy === 'provider' ? ' by the provider' : ''}.`
                ],
                detailRows: [
                    { label: 'Provider', value: provider.provider_name },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) },
                    { label: 'Reference', value: appointment.id }
                ],
                cta: {
                    label: 'Book a new appointment',
                    url: `${frontendUrl}/search`
                }
            });

            await sendBookingHtmlEmail(
                patient.email,
                'Appointment Cancelled · ResQ Health',
                patientTemplate
            );
        }

        if (provider.work_email && provider.notification_settings?.email) {
            const providerTemplate = renderBookingEmail({
                title: 'Appointment cancelled',
                preheader: `The appointment with ${patient.full_name} on ${appointmentDate} has been cancelled.`,
                eyebrow: 'Booking cancelled',
                headline: 'Appointment cancelled.',
                introParagraphs: [
                    `Hi ${provider.provider_name}, the appointment with ${patient.full_name} has been cancelled${cancelledBy === 'patient' ? ' by the patient' : ''}.`
                ],
                detailRows: [
                    { label: 'Patient', value: patient.full_name },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) },
                    { label: 'Reference', value: appointment.id }
                ],
                cta: {
                    label: 'View schedule',
                    url: `${frontendUrl}/provider/calendar`
                },
                footerReason: 'You received this email because an appointment on your ResQ Health provider account was cancelled.'
            });

            await sendBookingHtmlEmail(
                provider.work_email,
                'Appointment Cancelled · ResQ Health',
                providerTemplate
            );
        }
    } catch (error) {
        console.error('Error sending cancellation notifications:', error);
    }
}

async function sendBookingConfirmationToPatient(patient, provider, appointment, service) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const formattedAmount = formatNaira(service.price);
        const frontendUrl = getFrontendUrl();
        const isPending = appointment.status === 'pending';

        const buildTemplate = (recipientName) => {
            const detailRows = [
                { label: 'Service', value: service.category ? `${service.name} (${service.category})` : service.name },
                { label: 'Provider', value: provider.provider_name },
                { label: 'Date', value: appointmentDate },
                { label: 'Time', value: getBookingTime(appointment) },
                { label: 'Amount', value: formattedAmount },
                { label: 'Status', value: isPending ? 'Awaiting provider confirmation' : 'Confirmed' },
                { label: 'Reference', value: appointment.id }
            ];

            if (appointment.formData?.forWhom === 'Other' && appointment.formData?.patientName) {
                detailRows.push({ label: 'Patient', value: appointment.formData.patientName });
            }

            return renderBookingEmail({
                title: isPending ? 'Booking received' : 'Booking confirmed',
                preheader: `Your appointment on ${appointmentDate} at ${appointment.start_time} has been received.`,
                eyebrow: isPending ? 'Booking received' : 'Booking confirmed',
                headline: isPending ? 'Booking received.' : "You're all booked.",
                introParagraphs: [
                    isPending
                        ? `Hi ${recipientName}, thank you for booking with ResQ Health. Your request is awaiting confirmation from the provider.`
                        : `Hi ${recipientName}, your appointment is confirmed. Here are the details.`
                ],
                detailRows,
                callout: isPending
                    ? {
                        title: 'What happens next.',
                        text: 'Once the provider confirms your slot, you will receive an update to complete payment and finalize your booking.'
                    }
                    : null,
                cta: {
                    label: 'View booking',
                    url: `${frontendUrl}/booking-history`
                }
            });
        };

        if (patient.email) {
            await sendBookingHtmlEmail(
                patient.email,
                'Appointment Booking Confirmation · ResQ Health',
                buildTemplate(patient.full_name)
            );
            console.log(`Booking confirmation email sent to booker: ${patient.email}`);
        }

        if (
            appointment.formData?.forWhom === 'Other' &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference) &&
            appointment.formData?.patientEmail
        ) {
            await sendBookingHtmlEmail(
                appointment.formData.patientEmail,
                'Appointment Booking Confirmation · ResQ Health',
                buildTemplate(appointment.formData.patientName || 'Valued Patient')
            );
            console.log(`Booking confirmation email sent to patient: ${appointment.formData.patientEmail}`);
        }
    } catch (error) {
        console.error('Error sending booking confirmation email:', error);
    }
}

// From paymentController.js
async function sendPaymentNotifications(patient, provider, appointment, service) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const paidDate = formatDate(appointment.payment?.paidAt || new Date());
        const formattedAmount = formatNaira(appointment.payment?.amount);
        const frontendUrl = getFrontendUrl();

        const buildTemplate = (recipientName) => {
            const detailRows = [
                { label: 'Service', value: service.category ? `${service.name} (${service.category})` : service.name },
                { label: 'Provider', value: provider.provider_name },
                { label: 'Appointment', value: `${appointmentDate} · ${getBookingTime(appointment)}` },
                { label: 'Date paid', value: paidDate },
                { label: 'Reference', value: appointment.payment?.paystackReference || appointment.id }
            ];

            if (appointment.formData?.forWhom === 'Other' && appointment.formData?.patientName) {
                detailRows.push({ label: 'Patient', value: appointment.formData.patientName });
            }

            return renderPaymentEmail({
                title: 'Payment received',
                preheader: `We've received your payment of ${formattedAmount}. Your appointment is confirmed.`,
                eyebrow: 'Payment received',
                headline: 'Payment received.',
                introParagraphs: [
                    `Hi ${recipientName}, thank you for your payment. Your appointment is confirmed—keep this email for your records.`
                ],
                amountLabel: 'Amount paid',
                amountValue: formattedAmount,
                detailRows,
                callout: {
                    title: 'Before your visit.',
                    text: 'Please arrive 15 minutes early with a valid ID and your digital or printed payment receipt.'
                },
                cta: {
                    label: 'View booking',
                    url: `${frontendUrl}/booking-history`
                }
            });
        };

        if (patient && patient.email) {
            await sendBookingHtmlEmail(
                patient.email,
                'Payment received · ResQ Health',
                buildTemplate(patient.full_name)
            );
            console.log(`Payment confirmation email sent to booker: ${patient.email}`);
        }

        if (
            appointment.formData?.forWhom === 'Other' &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference) &&
            appointment.formData?.patientEmail
        ) {
            await sendBookingHtmlEmail(
                appointment.formData.patientEmail,
                'Payment received · ResQ Health',
                buildTemplate(appointment.formData.patientName || 'Valued Patient')
            );
            console.log(`Payment confirmation email sent to patient: ${appointment.formData.patientEmail}`);
        }
    } catch (error) {
        console.error('Error sending payment notifications:', error);
    }
}

async function sendPaymentFailureNotification(patient, provider, appointment, service, errorMessage) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const formattedAmount = formatNaira(service.price);
        const frontendUrl = getFrontendUrl();

        if (patient && patient.email) {
            const template = renderPaymentEmail({
                title: 'Payment unsuccessful',
                preheader: `Your payment of ${formattedAmount} could not be processed.`,
                eyebrow: 'Payment unsuccessful',
                headline: 'Payment didn’t go through.',
                introParagraphs: [
                    `Hi ${patient.full_name}, we couldn't process your payment for your upcoming appointment. You can retry payment anytime from your account.`
                ],
                amountLabel: 'Amount due',
                amountValue: formattedAmount,
                detailRows: [
                    { label: 'Service', value: service.name },
                    { label: 'Provider', value: provider.provider_name },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) },
                    { label: 'Reason', value: errorMessage || 'Transaction declined' },
                    { label: 'Reference', value: appointment.payment?.paystackReference || appointment.id }
                ],
                cta: {
                    label: 'Retry payment',
                    url: `${frontendUrl}/booking-history`
                }
            });

            await sendBookingHtmlEmail(
                patient.email,
                'Payment Failed · ResQ Health',
                template
            );
        }
    } catch (error) {
        console.error('Error sending payment failure notification:', error);
    }
}

async function sendPaymentConfirmationToProvider(provider, patient, appointment, service) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const formattedAmount = formatNaira(appointment.payment?.amount);
        const frontendUrl = getFrontendUrl();
        const patientName = appointment.formData?.forWhom === 'Other' ? appointment.formData.patientName : patient.full_name;
        const patientEmail = appointment.formData?.forWhom === 'Other' ? appointment.formData.patientEmail : patient.email;
        const patientPhone = appointment.formData?.forWhom === 'Other' ? appointment.formData.patientPhone : patient.phone_number;

        if (provider.work_email && provider.notification_settings?.email) {
            const template = renderPaymentEmail({
                title: 'Payment received',
                preheader: `Payment of ${formattedAmount} received for ${patientName}'s appointment.`,
                eyebrow: 'Payment received',
                headline: 'Payment received.',
                introParagraphs: [
                    `Hi ${provider.provider_name}, payment has been completed for ${patientName}'s appointment.`
                ],
                amountLabel: 'Amount paid',
                amountValue: formattedAmount,
                detailRows: [
                    { label: 'Service', value: service.name },
                    { label: 'Patient', value: patientName },
                    { label: 'Patient email', value: patientEmail },
                    { label: 'Patient phone', value: patientPhone },
                    { label: 'Date', value: appointmentDate },
                    { label: 'Time', value: getBookingTime(appointment) }
                ],
                cta: {
                    label: 'View in dashboard',
                    url: `${frontendUrl}/provider/payments`
                },
                footerReason: 'You received this email because a payment was completed for your ResQ Health provider account.'
            });

            await sendBookingHtmlEmail(
                provider.work_email,
                `Payment Received: Appointment with ${patientName} · ResQ Health`,
                template
            );
        }
    } catch (error) {
        console.error('Error sending payment confirmation to provider:', error);
    }
}

async function sendReceiptEmail(patient, appointment, pdfBuffer, filename) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const formattedAmount = appointment.payment?.amount ? formatNaira(appointment.payment.amount) : null;
        const frontendUrl = getFrontendUrl();

        const buildTemplate = (recipientName) =>
            renderPaymentEmail({
                title: 'Your payment receipt',
                preheader: `Your payment receipt for your appointment on ${appointmentDate} is attached.`,
                eyebrow: 'Payment receipt',
                headline: 'Your receipt is attached.',
                introParagraphs: [
                    `Hi ${recipientName}, thank you for your payment. Your official PDF receipt is attached to this email for your records.`
                ],
                amountLabel: formattedAmount ? 'Amount paid' : null,
                amountValue: formattedAmount,
                detailRows: [
                    { label: 'Appointment date', value: appointmentDate },
                    { label: 'Reference', value: appointment.payment?.paystackReference || appointment.id }
                ],
                cta: {
                    label: 'View bookings',
                    url: `${frontendUrl}/booking-history`
                }
            });

        const pdfAttachment = {
            filename,
            content: pdfBuffer
        };

        if (patient.email) {
            await sendBookingEmailWithAttachment(
                patient.email,
                'Your Payment Receipt · ResQ Health',
                buildTemplate(patient.full_name || 'Valued Patient'),
                pdfAttachment
            );
            console.log(`Receipt email sent to: ${patient.email}`);
        }

        if (
            appointment.formData?.forWhom === 'Other' &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference) &&
            appointment.formData?.patientEmail
        ) {
            const patientName = appointment.formData.patientName || 'Patient';
            await sendBookingEmailWithAttachment(
                appointment.formData.patientEmail,
                'Your Payment Receipt · ResQ Health',
                buildTemplate(patientName),
                pdfAttachment
            );
            console.log(`Receipt email sent to patient: ${appointment.formData.patientEmail}`);
        }
    } catch (error) {
        console.error('Error sending receipt email:', error);
        throw error;
    }
}

/**
 * Send notification to patient when an appointment is booked by a clinician via referral.
 * Informs the patient that the booking is pending and requires payment.
 */
async function sendReferralPaymentRequiredNotification(patient, provider, appointment, service, clinicianInfo = {}) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const doctorName = clinicianInfo?.full_name || appointment.formData?.clinicianName || 'Dr. Specialist';
        const doctorSpecialty = clinicianInfo?.specialty || appointment.formData?.doctorSpecialty || 'Consultant Specialist';
        const providerName = provider?.provider_name || 'Medical Diagnostic Center';
        const providerAddress = provider?.address || '';
        const serviceName = service?.name || 'Diagnostic Procedure';
        const servicePrice = Number(service?.price || appointment.payment?.amount || 0);
        const formattedPrice = formatNaira(servicePrice);

        const patientName = appointment.formData?.patientName || patient?.full_name || 'Valued Patient';
        const targetEmail = appointment.formData?.patientEmail || patient?.email;

        if (!targetEmail) {
            console.warn(`[sendReferralPaymentRequiredNotification] No recipient email found for appointment ${appointment.id}`);
            return;
        }

        const frontendUrl = getFrontendUrl();
        const paymentUrl = `${frontendUrl}/patient/appointments/${appointment.id}/pay`;
        const subject = `Action Required: Complete Payment for Your Referral Appointment · ResQ Health`;

        const template = renderPaymentEmail({
            title: 'Payment required',
            preheader: `Dr. ${doctorName} booked an appointment for you. Complete payment of ${formattedPrice} to confirm.`,
            eyebrow: 'Clinical referral',
            headline: 'Complete your booking.',
            introParagraphs: [
                `Hi ${patientName}, your clinician Dr. ${doctorName} (${doctorSpecialty}) scheduled an appointment for you on ResQ Health.`
            ],
            amountLabel: 'Amount due',
            amountValue: formattedPrice,
            detailRows: [
                { label: 'Referring doctor', value: `Dr. ${doctorName}` },
                { label: 'Service', value: serviceName },
                { label: 'Center', value: providerName },
                ...(providerAddress ? [{ label: 'Location', value: providerAddress }] : []),
                { label: 'Date', value: appointmentDate },
                { label: 'Time', value: getBookingTime(appointment) },
                { label: 'Reference', value: appointment.id }
            ],
            callout: {
                title: 'Slot on hold.',
                text: `This appointment has been reserved on your behalf, but payment of ${formattedPrice} is required to finalize and confirm your slot.`
            },
            cta: {
                label: `Pay for appointment (${formattedPrice})`,
                url: paymentUrl
            },
            footerReason: `You received this email regarding clinical referral #${appointment.id} initiated by Dr. ${doctorName}.`
        });

        await sendBookingHtmlEmail(targetEmail, subject, template);
        console.log(`✅ [NotificationService] Referral payment required email successfully sent to ${targetEmail} for appointment ${appointment.id}`);

        if (
            patient?.email &&
            patient.email.toLowerCase() !== targetEmail.toLowerCase() &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference)
        ) {
            await sendBookingHtmlEmail(patient.email, subject, template).catch(() => null);
        }
    } catch (err) {
        console.error('❌ [NotificationService] Error sending referral payment required notification:', err);
    }
}

module.exports = {
    sendPendingAppointmentNotification,
    sendRejectionNotification,
    sendAppointmentNotifications,
    sendCancellationNotifications,
    sendBookingConfirmationToPatient,
    sendPaymentNotifications,
    sendPaymentFailureNotification,
    sendPaymentConfirmationToProvider,
    sendReceiptEmail,
    sendReferralPaymentRequiredNotification
};
