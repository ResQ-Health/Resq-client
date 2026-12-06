const { parsePhoneNumberFromString } = require('libphonenumber-js');
const User = require('../models/User');
const PendingRegistration = require('../models/PendingRegistration');

const normalizePhoneNumber = (value) => {
    if (typeof value !== 'string' || !value.trim()) return null;

    const parsed = parsePhoneNumberFromString(value.trim(), process.env.PHONE_DEFAULT_COUNTRY || 'NG');
    return parsed?.isValid() ? parsed.number : null;
};

const phoneNumberInUse = async (phoneNumber, { excludeUserId, excludePendingId } = {}) => {
    const [user, pendingRegistration] = await Promise.all([
        User.findOne({
            phone_number: phoneNumber,
            ...(excludeUserId ? { id: { $ne: excludeUserId } } : {})
        }).select('id').lean(),
        PendingRegistration.findOne({
            phone_number: phoneNumber,
            ...(excludePendingId ? { id: { $ne: excludePendingId } } : {})
        }).select('id').lean()
    ]);

    return Boolean(user || pendingRegistration);
};

module.exports = { normalizePhoneNumber, phoneNumberInUse };
