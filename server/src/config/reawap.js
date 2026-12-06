const axios = require('axios');
const { randomUUID } = require('crypto');

const REAWAP_API_URL = 'https://reawap.com/api/v1';

const sendWhatsAppOTP = async (phoneNumber, otp, name) => {
    const apiKey = process.env.REAWAP_API_KEY?.trim();
    if (!apiKey) {
        throw new Error('REAWAP_API_KEY is required for WhatsApp OTP delivery');
    }

    if (!phoneNumber) {
        throw new Error('A phone number is required for WhatsApp OTP delivery');
    }

    const recipientName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
    const payload = {
        to: phoneNumber.trim(),
        text: [
            '*ResQ Health Account Verification*',
            '',
            `Hello${recipientName ? ` ${recipientName}` : ''},`,
            '',
            'Your one-time verification code is:',
            `*${otp}*`,
            '',
            'This code expires in 60 minutes. For your security, do not share it with anyone. ResQ Health will never ask you to disclose this code.',
            '',
            'If you did not request this code, please ignore this message.',
            '',
            'Kind regards,',
            'ResQ Health Support'
        ].join('\n')
    };

    if (!payload.to.startsWith('+') && process.env.REAWAP_COUNTRY) {
        payload.country = process.env.REAWAP_COUNTRY.trim().toUpperCase();
    }

    let response;
    try {
        response = await axios.post(`${REAWAP_API_URL}/messages`, payload, {
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'Idempotency-Key': randomUUID()
            },
            timeout: 15000
        });
    } catch (error) {
        if (error.response?.data?.code === 'plan_limit') {
            throw new Error(
                'WhatsApp OTP delivery is unavailable because the Reawap account has reached its plan limit. Upgrade the Reawap plan or switch OTP delivery to email.'
            );
        }
        throw error;
    }

    return response.data;
};

const sendOTP = async ({ email, phoneNumber, otp, name }) => {
    const channel = (process.env.OTP_DELIVERY_CHANNEL || 'email').trim().toLowerCase();

    if (channel === 'email') {
        const { sendOTPEmail } = require('./email');
        return sendOTPEmail(email.toLowerCase().trim(), otp, name);
    }

    if (channel === 'whatsapp') {
        return sendWhatsAppOTP(phoneNumber, otp, name);
    }

    throw new Error('OTP_DELIVERY_CHANNEL must be either "email" or "whatsapp"');
};

module.exports = { sendOTP, sendWhatsAppOTP };
