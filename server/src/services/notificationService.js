// src/services/notificationService.js

const { sendTemplatedEmail } = require('../config/email');
const { getFrontendUrl } = require('../config/frontendUrl');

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
        if (provider.work_email && provider.notification_settings?.email) {
            await sendTemplatedEmail('booking.new_request_provider', provider.work_email, {
                providerName: provider.provider_name,
                patientName: patient.full_name,
                date: formatDate(appointment.appointment_date),
                time: getBookingTime(appointment),
                reference: appointment.id
            });
        }
    } catch (error) {
        console.error('Error sending pending appointment notification:', error);
    }
}

async function sendRejectionNotification(patient, provider, appointment) {
    try {
        if (patient.email) {
            await sendTemplatedEmail('booking.rejected_patient', patient.email, {
                recipientName: patient.full_name,
                providerName: provider.provider_name,
                date: formatDate(appointment.appointment_date),
                time: getBookingTime(appointment),
                reference: appointment.id
            });
        }
    } catch (error) {
        console.error('Error sending rejection notification:', error);
    }
}

async function sendAppointmentNotifications(patient, provider, appointment) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const bookingTime = getBookingTime(appointment);

        if (patient.email) {
            await sendTemplatedEmail('booking.confirmed_patient', patient.email, {
                recipientName: patient.full_name,
                providerName: provider.provider_name,
                date: appointmentDate,
                time: bookingTime,
                reference: appointment.id
            });
        }

        if (provider.work_email && provider.notification_settings?.email) {
            await sendTemplatedEmail('booking.confirmed_provider', provider.work_email, {
                providerName: provider.provider_name,
                patientName: patient.full_name,
                date: appointmentDate,
                time: bookingTime,
                reference: appointment.id
            });
        }
    } catch (error) {
        console.error('Error sending notifications:', error);
    }
}

async function sendCancellationNotifications(patient, provider, appointment, cancelledBy) {
    try {
        const appointmentDate = formatDate(appointment.appointment_date);
        const bookingTime = getBookingTime(appointment);

        if (patient.email) {
            await sendTemplatedEmail('booking.cancelled_patient', patient.email, {
                recipientName: patient.full_name,
                providerName: provider.provider_name,
                date: appointmentDate,
                time: bookingTime,
                reference: appointment.id,
                cancelledBy
            });
        }

        if (provider.work_email && provider.notification_settings?.email) {
            await sendTemplatedEmail('booking.cancelled_provider', provider.work_email, {
                providerName: provider.provider_name,
                patientName: patient.full_name,
                date: appointmentDate,
                time: bookingTime,
                reference: appointment.id,
                cancelledBy
            });
        }
    } catch (error) {
        console.error('Error sending cancellation notifications:', error);
    }
}

async function sendBookingConfirmationToPatient(patient, provider, appointment, service) {
    try {
        const isPending = appointment.status === 'pending';
        const templateKey = isPending ? 'booking.received_patient' : 'booking.confirmed_patient';
        const baseData = {
            serviceName: service.category ? `${service.name} (${service.category})` : service.name,
            providerName: provider.provider_name,
            date: formatDate(appointment.appointment_date),
            time: getBookingTime(appointment),
            amount: formatNaira(service.price),
            reference: appointment.id,
            patientName: appointment.formData?.forWhom === 'Other' ? appointment.formData?.patientName : undefined
        };

        if (patient.email) {
            await sendTemplatedEmail(templateKey, patient.email, {
                ...baseData,
                recipientName: patient.full_name
            });
            console.log(`Booking confirmation email sent to booker: ${patient.email}`);
        }

        if (
            appointment.formData?.forWhom === 'Other' &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference) &&
            appointment.formData?.patientEmail
        ) {
            await sendTemplatedEmail(templateKey, appointment.formData.patientEmail, {
                ...baseData,
                recipientName: appointment.formData.patientName || 'Valued Patient'
            });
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
        const baseData = {
            amount: formatNaira(appointment.payment?.amount),
            serviceName: service.category ? `${service.name} (${service.category})` : service.name,
            providerName: provider.provider_name,
            appointmentSummary: `${appointmentDate} · ${getBookingTime(appointment)}`,
            paidDate: formatDate(appointment.payment?.paidAt || new Date()),
            reference: appointment.payment?.paystackReference || appointment.id,
            patientName: appointment.formData?.forWhom === 'Other' ? appointment.formData?.patientName : undefined
        };

        if (patient && patient.email) {
            await sendTemplatedEmail('payment.received_patient', patient.email, {
                ...baseData,
                recipientName: patient.full_name
            });
            console.log(`Payment confirmation email sent to booker: ${patient.email}`);
        }

        if (
            appointment.formData?.forWhom === 'Other' &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference) &&
            appointment.formData?.patientEmail
        ) {
            await sendTemplatedEmail('payment.received_patient', appointment.formData.patientEmail, {
                ...baseData,
                recipientName: appointment.formData.patientName || 'Valued Patient'
            });
            console.log(`Payment confirmation email sent to patient: ${appointment.formData.patientEmail}`);
        }
    } catch (error) {
        console.error('Error sending payment notifications:', error);
    }
}

async function sendPaymentFailureNotification(patient, provider, appointment, service, errorMessage) {
    try {
        if (patient && patient.email) {
            await sendTemplatedEmail('payment.failed_patient', patient.email, {
                recipientName: patient.full_name,
                amount: formatNaira(service.price),
                serviceName: service.name,
                providerName: provider.provider_name,
                date: formatDate(appointment.appointment_date),
                time: getBookingTime(appointment),
                reason: errorMessage || 'Transaction declined',
                reference: appointment.payment?.paystackReference || appointment.id
            });
        }
    } catch (error) {
        console.error('Error sending payment failure notification:', error);
    }
}

async function sendPaymentConfirmationToProvider(provider, patient, appointment, service) {
    try {
        const isOther = appointment.formData?.forWhom === 'Other';
        const patientName = isOther ? appointment.formData.patientName : patient.full_name;
        const patientEmail = isOther ? appointment.formData.patientEmail : patient.email;
        const patientPhone = isOther ? appointment.formData.patientPhone : patient.phone_number;

        if (provider.work_email && provider.notification_settings?.email) {
            await sendTemplatedEmail('payment.received_provider', provider.work_email, {
                providerName: provider.provider_name,
                amount: formatNaira(appointment.payment?.amount),
                serviceName: service.name,
                patientName,
                patientEmail,
                patientPhone,
                date: formatDate(appointment.appointment_date),
                time: getBookingTime(appointment)
            });
        }
    } catch (error) {
        console.error('Error sending payment confirmation to provider:', error);
    }
}

async function sendReceiptEmail(patient, appointment, pdfBuffer, filename) {
    try {
        const baseData = {
            amount: appointment.payment?.amount ? formatNaira(appointment.payment.amount) : null,
            date: formatDate(appointment.appointment_date),
            reference: appointment.payment?.paystackReference || appointment.id
        };
        const pdfAttachment = {
            filename,
            content: pdfBuffer
        };

        if (patient.email) {
            await sendTemplatedEmail(
                'payment.receipt_attached',
                patient.email,
                { ...baseData, recipientName: patient.full_name || 'Valued Patient' },
                { attachment: pdfAttachment }
            );
            console.log(`Receipt email sent to: ${patient.email}`);
        }

        if (
            appointment.formData?.forWhom === 'Other' &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference) &&
            appointment.formData?.patientEmail
        ) {
            await sendTemplatedEmail(
                'payment.receipt_attached',
                appointment.formData.patientEmail,
                { ...baseData, recipientName: appointment.formData.patientName || 'Patient' },
                { attachment: pdfAttachment }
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
        const templateData = {
            recipientName: patientName,
            doctorName,
            doctorSpecialty,
            amount: formattedPrice,
            serviceName,
            providerName,
            providerAddress,
            date: formatDate(appointment.appointment_date),
            time: getBookingTime(appointment),
            reference: appointment.id,
            paymentUrl: `${frontendUrl}/patient/appointments/${appointment.id}/pay`
        };

        await sendTemplatedEmail('payment.referral_required', targetEmail, templateData);
        console.log(`✅ [NotificationService] Referral payment required email successfully sent to ${targetEmail} for appointment ${appointment.id}`);

        if (
            patient?.email &&
            patient.email.toLowerCase() !== targetEmail.toLowerCase() &&
            ['Patient', 'Both'].includes(appointment.formData?.communicationPreference)
        ) {
            await sendTemplatedEmail('payment.referral_required', patient.email, templateData).catch(() => null);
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
