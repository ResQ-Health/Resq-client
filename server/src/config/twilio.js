const twilio = require('twilio');

const getTwilioConfig = () => ({
    accountSid: String(process.env.TWILIO_ACCOUNT_SID || '').trim(),
    authToken: String(process.env.TWILIO_AUTH_TOKEN || '').trim(),
    verifyServiceSid: String(process.env.TWILIO_VERIFY_SERVICE_SID || '').trim(),
});

const isTwilioVerifyConfigured = () => {
    const { accountSid, authToken, verifyServiceSid } = getTwilioConfig();
    return Boolean(accountSid && authToken && verifyServiceSid);
};

const getVerifyService = () => {
    const { accountSid, authToken, verifyServiceSid } = getTwilioConfig();
    if (!accountSid || !authToken || !verifyServiceSid) {
        throw new Error(
            'Twilio Verify is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID.'
        );
    }
    const client = twilio(accountSid, authToken);
    return client.verify.v2.services(verifyServiceSid);
};

const sendTwilioPhoneOtp = async (phoneNumber) => {
    const service = getVerifyService();
    return service.verifications.create({
        to: String(phoneNumber || '').trim(),
        channel: 'sms',
    });
};

const checkTwilioPhoneOtp = async (phoneNumber, code) => {
    const service = getVerifyService();
    try {
        const verificationCheck = await service.verificationChecks.create({
            to: String(phoneNumber || '').trim(),
            code: String(code || '').trim(),
        });
        return {
            valid: verificationCheck.status === 'approved',
            status: verificationCheck.status,
            expired: false,
        };
    } catch (error) {
        if (error?.status === 404 || error?.code === 20404) {
            return {
                valid: false,
                status: 'expired',
                expired: true,
            };
        }
        throw error;
    }
};

module.exports = {
    isTwilioVerifyConfigured,
    sendTwilioPhoneOtp,
    checkTwilioPhoneOtp,
};
