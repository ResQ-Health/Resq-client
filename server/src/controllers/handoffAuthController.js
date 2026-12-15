const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { nanoid } = require('nanoid');
const User = require('../models/User');
const Provider = require('../models/Provider');
const ClientAuthOtp = require('../models/ClientAuthOtp');
const { sendOTPEmail } = require('../config/email');
const {
    sendTwilioPhoneOtp,
    checkTwilioPhoneOtp,
    isTwilioVerifyConfigured,
} = require('../config/twilio');
const { normalizePhoneNumber, phoneNumberInUse } = require('../utils/phoneNumber');

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_RESENDS = 3;
const OTP_LOCK_FIRST_MS = 5 * 60 * 1000;
const OTP_LOCK_REPEAT_MS = 15 * 60 * 1000;
const PW_MAX_ATTEMPTS = 5;
const PW_LOCK_MS = 15 * 60 * 1000;

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const safeHashEqual = (hashA, hashB) => {
    if (!hashA || !hashB || hashA.length !== hashB.length) return false;
    return crypto.timingSafeEqual(Buffer.from(hashA, 'utf8'), Buffer.from(hashB, 'utf8'));
};

const generateNumericOtp = () => String(crypto.randomInt(100000, 1000000));

const getJwtSecret = () => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is not configured');
    }
    return process.env.JWT_SECRET;
};

const generateToken = (userId) =>
    jwt.sign({ userId }, getJwtSecret(), { expiresIn: '30d' });

const getDefaultWorkingHours = () => {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    return days.map((day) => {
        const isWeekend = day === 'Saturday' || day === 'Sunday';
        return {
            day,
            isAvailable: !isWeekend,
            startTime: isWeekend ? '' : '09:00 AM',
            endTime: isWeekend ? '' : '05:00 PM'
        };
    });
};

const computePatientOnboardingStatus = (user) => {
    const isNonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;
    const pd = user?.personal_details || {};
    const [fn, ...lnParts] = (user?.full_name || '').split(' ');
    const firstName = pd.first_name || fn || '';
    const lastName = pd.last_name || lnParts.join(' ') || '';
    const personalComplete =
        isNonEmpty(firstName) &&
        isNonEmpty(lastName) &&
        isNonEmpty(pd.date_of_birth || '') &&
        isNonEmpty(pd.gender || '');

    const cd = user?.contact_details || {};
    const contactComplete =
        isNonEmpty(cd.email_address || user?.email || '') &&
        isNonEmpty(cd.phone_number || user?.phone_number || '');

    const ld = user?.location_details || {};
    const locationComplete =
        isNonEmpty(ld.address || '') && isNonEmpty(ld.city || '') && isNonEmpty(ld.state || '');

    const md = user?.metadata || {};
    const ec = md.emergency_contact || {};
    const nok = md.next_of_kin || {};
    const emergencyComplete =
        isNonEmpty(ec.first_name || '') &&
        isNonEmpty(ec.last_name || '') &&
        isNonEmpty(ec.phone_number || '') &&
        isNonEmpty(ec.relationship_to_you || '');
    const nokRaw =
        isNonEmpty(nok.first_name || '') &&
        isNonEmpty(nok.last_name || '') &&
        isNonEmpty(nok.phone_number || '') &&
        isNonEmpty(nok.relationship_to_you || '');
    const nokComplete = nokRaw || (md.same_as_emergency_contact === true && emergencyComplete);

    const missing = [];
    if (!personalComplete) missing.push('personal_details');
    if (!contactComplete) missing.push('contact_details');
    if (!locationComplete) missing.push('location_details');
    if (!emergencyComplete) missing.push('emergency_contact');
    if (!nokComplete) missing.push('next_of_kin');

    return {
        is_onboarding_complete: missing.length === 0,
        missing_sections: missing
    };
};

const buildClientUserData = async (user) => {
    const isProvider =
        user.user_type === 'DiagnosticProvider' || user.user_type === 'Clinician';

    const userData = {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone_number: user.phone_number,
        user_type: user.user_type,
        is_admin: user.is_admin,
        email_verified: user.email_verified,
        phone_verified: user.phone_verified,
        created_at: user.created_at,
        profile_picture: user.profile_picture || { url: '' }
    };

    if (isProvider) {
        const provider = await Provider.findOne({ user_id: user.id });
        if (provider) {
            userData.provider = {
                id: provider.id,
                provider_name: provider.provider_name,
                work_email: provider.work_email,
                work_phone: provider.work_phone,
                services: provider.services,
                profile_complete: provider.profile_complete
            };
            userData.is_onboarding_complete = provider.profile_complete;
            userData.profile_complete = provider.profile_complete;
        } else {
            userData.is_onboarding_complete = false;
            userData.profile_complete = false;
        }
    } else {
        const onboarding = computePatientOnboardingStatus(user);
        userData.is_onboarding_complete = onboarding.is_onboarding_complete;
        userData.onboarding_missing_sections = onboarding.missing_sections;
    }

    return userData;
};

const normalizeRole = (role) =>
    role === 'DiagnosticProvider' || role === 'provider' ? 'DiagnosticProvider' : 'Patient';

const userMatchesRole = (user, role) => {
    if (!user) return false;
    if (role === 'DiagnosticProvider') {
        return user.user_type === 'DiagnosticProvider' || user.user_type === 'Clinician';
    }
    return user.user_type === 'Patient';
};

const roleLabel = (userType) =>
    userType === 'DiagnosticProvider'
        ? 'Diagnostic Provider'
        : userType === 'Clinician'
            ? 'Clinician'
            : 'Patient';

const findUserByDestination = async (channel, normalizedDest) => {
    if (channel === 'email') {
        return User.findOne({ email: normalizedDest }).select('+password');
    }
    return User.findOne({
        $or: [
            { phone_number: normalizedDest },
            { 'contact_details.phone_number': normalizedDest }
        ]
    }).select('+password');
};

// POST /api/v1/auth/otp/send
const sendPortalOtp = async (req, res) => {
    try {
        const { channel = 'email', destination, purpose = 'auth', role = 'Patient', isResend = false } = req.body;
        const safeRole = normalizeRole(role);
        const safePurpose = purpose === 'reset' ? 'reset' : 'auth';
        const safeChannel = channel === 'phone' ? 'phone' : 'email';

        if (!destination) {
            return res.status(400).json({
                success: false,
                message: safeChannel === 'phone' ? 'Enter your phone number.' : 'Enter your email address.'
            });
        }

        let normalizedDest = '';
        if (safeChannel === 'email') {
            normalizedDest = String(destination).trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedDest)) {
                return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
            }
        } else {
            const parsed = normalizePhoneNumber(String(destination));
            if (!parsed) {
                return res.status(400).json({
                    success: false,
                    message: 'Enter a valid phone number including country code.'
                });
            }
            normalizedDest = parsed;
        }

        const existingOtp = await ClientAuthOtp.findOne({
            destination: normalizedDest,
            purpose: safePurpose,
            role: safeRole
        });
        const now = Date.now();

        if (existingOtp?.lockUntil && existingOtp.lockUntil.getTime() > now) {
            return res.status(429).json({
                success: false,
                error: 'locked',
                until: existingOtp.lockUntil.getTime(),
                message: 'Too many wrong codes. Please try again later.'
            });
        }
        if (isResend && existingOtp?.resendAt && existingOtp.resendAt.getTime() > now) {
            return res.status(429).json({
                success: false,
                error: 'cooldown',
                until: existingOtp.resendAt.getTime(),
                message: 'Please wait before requesting another code.'
            });
        }
        if (isResend && (existingOtp?.resends || 0) >= OTP_MAX_RESENDS) {
            return res.status(429).json({
                success: false,
                error: 'resends',
                message: 'You have used all your resends. Please try again later.'
            });
        }

        const existingUser = await findUserByDestination(safeChannel, normalizedDest);
        if (safePurpose === 'auth' && existingUser && !userMatchesRole(existingUser, safeRole)) {
            return res.status(403).json({
                success: false,
                message: `This ${safeChannel === 'phone' ? 'phone number' : 'email'} is registered as a ${roleLabel(existingUser.user_type)} account. Please use the ${roleLabel(existingUser.user_type)} sign-in page.`
            });
        }

        const shouldSend =
            safePurpose !== 'reset' || (existingUser && userMatchesRole(existingUser, safeRole));

        if (safeChannel === 'phone' && shouldSend && !isTwilioVerifyConfigured()) {
            return res.status(503).json({
                success: false,
                message: 'Phone code delivery is unavailable right now. Please use Continue with email, Google, or Sign in with a password.'
            });
        }

        const otpCode = safeChannel === 'email' ? generateNumericOtp() : null;
        const codeHash = safeChannel === 'email' ? sha256(otpCode) : 'twilio_verify';
        const expiresAt = new Date(now + OTP_TTL_MS);
        const resendAt = new Date(now + OTP_COOLDOWN_MS);
        const nextResends = isResend ? (existingOtp?.resends || 0) + 1 : 0;

        if (shouldSend) {
            try {
                if (safeChannel === 'email') {
                    await sendOTPEmail(normalizedDest, otpCode, existingUser?.full_name || '');
                } else {
                    await sendTwilioPhoneOtp(normalizedDest);
                }
            } catch (deliveryError) {
                console.error(`[Portal OTP] Delivery error (${safeChannel}):`, deliveryError.message);
                const status = deliveryError?.status === 429 ? 429 : 503;
                return res.status(status).json({
                    success: false,
                    message:
                        safeChannel === 'phone'
                            ? 'Phone code delivery is unavailable right now. Please use Continue with email, Google, or Sign in with a password.'
                            : 'Could not send the verification email right now. Please try again.'
                });
            }
        }

        await ClientAuthOtp.findOneAndUpdate(
            { destination: normalizedDest, purpose: safePurpose, role: safeRole },
            {
                $set: {
                    channel: safeChannel,
                    codeHash,
                    resendAt,
                    expiresAt,
                    resends: nextResends,
                    ...(isResend ? {} : { attempts: 0 })
                }
            },
            { upsert: true, new: true }
        );

        return res.status(200).json({
            success: true,
            destination: normalizedDest,
            resendAt: resendAt.getTime(),
            resendsLeft: Math.max(0, OTP_MAX_RESENDS - nextResends),
            message: 'Verification code sent.'
        });
    } catch (error) {
        console.error('sendPortalOtp error:', error);
        return res.status(500).json({
            success: false,
            message: 'Could not send verification code.'
        });
    }
};

// POST /api/v1/auth/otp/verify
const verifyPortalOtp = async (req, res) => {
    try {
        const { channel = 'email', destination, code, purpose = 'auth', role = 'Patient' } = req.body;
        const safeRole = normalizeRole(role);
        const safePurpose = purpose === 'reset' ? 'reset' : 'auth';
        const safeChannel = channel === 'phone' ? 'phone' : 'email';

        if (!destination || !code) {
            return res.status(400).json({
                success: false,
                message: 'Destination and 6-digit code are required.'
            });
        }

        const normalizedDest =
            safeChannel === 'email'
                ? String(destination).trim().toLowerCase()
                : normalizePhoneNumber(String(destination));
        if (!normalizedDest) {
            return res.status(400).json({ success: false, message: 'Invalid destination.' });
        }

        const record = await ClientAuthOtp.findOne({
            destination: normalizedDest,
            purpose: safePurpose,
            role: safeRole
        });

        const now = new Date();
        if (record?.lockUntil && record.lockUntil > now) {
            return res.status(429).json({
                success: false,
                error: 'locked',
                until: record.lockUntil.getTime(),
                message: 'Too many wrong codes. Please try again later.'
            });
        }

        if (!record || !record.codeHash || !record.expiresAt || record.expiresAt <= now) {
            return res.status(400).json({
                success: false,
                error: 'expired',
                message: 'That code has expired. Send a new code.'
            });
        }

        const recordFailedAttempt = async () => {
            record.attempts = (record.attempts || 0) + 1;
            if (record.attempts >= OTP_MAX_ATTEMPTS) {
                const lockMs = record.lockCount > 0 ? OTP_LOCK_REPEAT_MS : OTP_LOCK_FIRST_MS;
                record.lockUntil = new Date(Date.now() + lockMs);
                record.lockCount = (record.lockCount || 0) + 1;
                record.attempts = 0;
                record.codeHash = null;
                await record.save();
                return res.status(429).json({
                    success: false,
                    error: 'locked',
                    until: record.lockUntil.getTime(),
                    repeat: lockMs === OTP_LOCK_REPEAT_MS,
                    message: 'Too many wrong codes. Please try again later.'
                });
            }
            await record.save();
            return res.status(400).json({
                success: false,
                error: 'wrong',
                left: OTP_MAX_ATTEMPTS - record.attempts,
                message: 'That code is not right.'
            });
        };

        const trimmedCode = String(code).trim();
        if (safeChannel === 'phone' && record.codeHash === 'twilio_verify') {
            let twilioResult;
            try {
                twilioResult = await checkTwilioPhoneOtp(normalizedDest, trimmedCode);
            } catch (verifyError) {
                console.error('[Portal OTP] Twilio verification check error:', verifyError.message);
                const status = verifyError?.status === 429 ? 429 : 503;
                return res.status(status).json({
                    success: false,
                    message: 'Unable to verify that phone code right now. Please try again.'
                });
            }

            if (twilioResult.expired) {
                record.codeHash = null;
                await record.save();
                return res.status(400).json({
                    success: false,
                    error: 'expired',
                    message: 'That code has expired. Send a new code.'
                });
            }

            if (!twilioResult.valid) {
                return recordFailedAttempt();
            }
        } else {
            const submittedHash = sha256(trimmedCode);
            if (!safeHashEqual(record.codeHash, submittedHash)) {
                return recordFailedAttempt();
            }
        }

        await ClientAuthOtp.deleteOne({ _id: record._id });

        const existingUser = await findUserByDestination(safeChannel, normalizedDest);
        if (existingUser && !userMatchesRole(existingUser, safeRole)) {
            return res.status(403).json({
                success: false,
                message: `This account is registered as a ${roleLabel(existingUser.user_type)}.`
            });
        }

        if (safePurpose === 'reset') {
            if (!existingUser) {
                const setupToken = jwt.sign(
                    { purpose: 'resq2025_setup', channel: safeChannel, destination: normalizedDest, role: safeRole },
                    getJwtSecret(),
                    { expiresIn: '20m' }
                );
                return res.status(200).json({
                    success: true,
                    needsSetup: true,
                    setupToken
                });
            }

            const resetToken = jwt.sign(
                { purpose: 'resq2025_reset', userId: existingUser.id, email: existingUser.email, role: safeRole },
                getJwtSecret(),
                { expiresIn: '10m' }
            );
            return res.status(200).json({
                success: true,
                resetToken
            });
        }

        if (existingUser) {
            if (safeChannel === 'email') existingUser.email_verified = true;
            if (safeChannel === 'phone') existingUser.phone_verified = true;
            await existingUser.save();

            const token = generateToken(existingUser.id);
            const userData = await buildClientUserData(existingUser);
            return res.status(200).json({
                success: true,
                needsSetup: false,
                token,
                data: { ...userData, token }
            });
        }

        const setupToken = jwt.sign(
            { purpose: 'resq2025_setup', channel: safeChannel, destination: normalizedDest, role: safeRole },
            getJwtSecret(),
            { expiresIn: '20m' }
        );
        return res.status(200).json({
            success: true,
            needsSetup: true,
            setupToken,
            channel: safeChannel,
            destination: normalizedDest
        });
    } catch (error) {
        console.error('verifyPortalOtp error:', error);
        return res.status(500).json({
            success: false,
            message: 'Verification failed.'
        });
    }
};

// POST /api/v1/auth/otp/complete-setup
const completePortalSetup = async (req, res) => {
    try {
        const { setupToken } = req.body;
        if (!setupToken) {
            return res.status(401).json({
                success: false,
                error: 'regexpired',
                message: 'Your verification timed out. Please verify again.'
            });
        }

        let decoded;
        try {
            decoded = jwt.verify(setupToken, getJwtSecret());
        } catch {
            return res.status(401).json({
                success: false,
                error: 'regexpired',
                message: 'Your verification timed out. Please verify again.'
            });
        }

        if (decoded.purpose !== 'resq2025_setup' || !decoded.destination || !decoded.role) {
            return res.status(401).json({
                success: false,
                error: 'regexpired',
                message: 'Invalid setup token.'
            });
        }

        const safeRole = normalizeRole(decoded.role);
        const verifiedChannel = decoded.channel === 'phone' ? 'phone' : 'email';
        const verifiedDest = String(decoded.destination);

        if (safeRole === 'DiagnosticProvider') {
            const orgName = String(req.body.orgName || '').replace(/\s+/g, ' ').trim();
            const address = String(req.body.address || '').replace(/\s+/g, ' ').trim();
            const rawPhone =
                verifiedChannel === 'phone' ? verifiedDest : String(req.body.workPhone || '').trim();
            const rawEmail =
                verifiedChannel === 'email' ? verifiedDest : String(req.body.workEmail || '').trim().toLowerCase();

            if (orgName.length < 2) {
                return res.status(400).json({ success: false, message: 'Enter your organisation name.' });
            }
            if (address.length < 4) {
                return res.status(400).json({ success: false, message: 'Enter your facility address.' });
            }
            const normalizedPhone = normalizePhoneNumber(rawPhone);
            if (!normalizedPhone) {
                return res.status(400).json({ success: false, message: 'Enter a valid work phone number.' });
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)) {
                return res.status(400).json({ success: false, message: 'Enter a valid work email address.' });
            }

            if (await User.findOne({ email: rawEmail })) {
                return res.status(409).json({
                    success: false,
                    error: 'emailTaken',
                    message: 'That email is already on another ResQ account.'
                });
            }
            if (await Provider.findOne({ work_email: rawEmail })) {
                return res.status(409).json({
                    success: false,
                    error: 'emailTaken',
                    message: 'That work email is already registered.'
                });
            }
            if (await phoneNumberInUse(normalizedPhone)) {
                return res.status(409).json({
                    success: false,
                    error: 'phoneTaken',
                    message: 'That phone number is already on another ResQ account.'
                });
            }

            const user = await User.create({
                full_name: orgName,
                email: rawEmail,
                password: nanoid(24),
                phone_number: normalizedPhone,
                user_type: 'DiagnosticProvider',
                email_verified: verifiedChannel === 'email',
                phone_verified: verifiedChannel === 'phone'
            });

            await Provider.create({
                user_id: user.id,
                provider_name: orgName,
                work_email: rawEmail,
                work_phone: normalizedPhone,
                address: { street: address },
                working_hours: getDefaultWorkingHours()
            });

            const token = generateToken(user.id);
            const userData = await buildClientUserData(user);
            return res.status(201).json({
                success: true,
                token,
                data: { ...userData, token }
            });
        }

        // Patient setup
        const fn = String(req.body.firstName || '').replace(/\s+/g, ' ').trim();
        const ln = String(req.body.lastName || '').replace(/\s+/g, ' ').trim();
        if (fn.length < 2 || ln.length < 2) {
            return res.status(400).json({ success: false, message: 'First name and last name are required.' });
        }

        const email =
            verifiedChannel === 'email'
                ? verifiedDest.toLowerCase()
                : String(req.body.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid email address for your booking confirmations.'
            });
        }

        let phoneNumber = '';
        if (verifiedChannel === 'phone') {
            phoneNumber = verifiedDest;
        } else if (req.body.phoneNumber && String(req.body.phoneNumber).trim()) {
            const parsed = normalizePhoneNumber(String(req.body.phoneNumber));
            if (!parsed) {
                return res.status(400).json({ success: false, message: 'Enter a valid phone number.' });
            }
            phoneNumber = parsed;
        }

        if (await User.findOne({ email })) {
            return res.status(409).json({
                success: false,
                error: 'emailTaken',
                message: 'That email is already on another ResQ account.'
            });
        }
        if (phoneNumber && (await phoneNumberInUse(phoneNumber))) {
            return res.status(409).json({
                success: false,
                error: 'phoneTaken',
                message: 'That phone number is already on another ResQ account.'
            });
        }

        const user = await User.create({
            full_name: `${fn} ${ln}`.trim(),
            email,
            password: nanoid(24),
            ...(phoneNumber ? { phone_number: phoneNumber } : {}),
            user_type: 'Patient',
            email_verified: verifiedChannel === 'email',
            phone_verified: verifiedChannel === 'phone',
            personal_details: {
                first_name: fn,
                last_name: ln,
                date_of_birth: '',
                gender: ''
            },
            contact_details: {
                email_address: email,
                phone_number: phoneNumber
            }
        });

        const token = generateToken(user.id);
        const userData = await buildClientUserData(user);
        return res.status(201).json({
            success: true,
            token,
            data: { ...userData, token }
        });
    } catch (error) {
        console.error('completePortalSetup error:', error);
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'An account with that email or phone number already exists.'
            });
        }
        return res.status(500).json({
            success: false,
            message: 'Could not complete account setup.'
        });
    }
};

// POST /api/v1/auth/portal-login
const portalPasswordLogin = async (req, res) => {
    try {
        const { identifier, password, role = 'Patient' } = req.body;
        const safeRole = normalizeRole(role);
        const rawIdent = String(identifier || '').trim();

        if (!rawIdent || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email or phone number and password are required.'
            });
        }

        const isEmail = rawIdent.includes('@');
        const normalizedDest = isEmail
            ? rawIdent.toLowerCase()
            : normalizePhoneNumber(rawIdent);

        if (!normalizedDest) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid email address or phone number.'
            });
        }

        const now = new Date();
        const attemptRec = await ClientAuthOtp.findOne({
            destination: normalizedDest,
            purpose: 'login',
            role: safeRole
        });
        if (attemptRec?.lockUntil && attemptRec.lockUntil > now) {
            return res.status(429).json({
                success: false,
                error: 'pwlocked',
                until: attemptRec.lockUntil.getTime(),
                message: 'Too many wrong password attempts. Try again later or sign in with a code.'
            });
        }

        const user = await findUserByDestination(isEmail ? 'email' : 'phone', normalizedDest);
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'That phone number, email or password is not right.'
            });
        }

        if (!userMatchesRole(user, safeRole)) {
            return res.status(403).json({
                success: false,
                message: `This account is registered as a ${roleLabel(user.user_type)}. Please use the ${roleLabel(user.user_type)} sign-in page.`
            });
        }

        if (!user.password) {
            return res.status(401).json({
                success: false,
                message: 'This account uses Google or code sign-in. Use one of those or reset your password.'
            });
        }

        const isCorrect = await user.matchPassword(password);
        if (!isCorrect) {
            const nextAttempts = (attemptRec?.attempts || 0) + 1;
            const locked = nextAttempts >= PW_MAX_ATTEMPTS;
            const lockUntil = locked ? new Date(Date.now() + PW_LOCK_MS) : null;
            await ClientAuthOtp.findOneAndUpdate(
                { destination: normalizedDest, purpose: 'login', role: safeRole },
                {
                    $set: {
                        channel: isEmail ? 'email' : 'phone',
                        attempts: locked ? 0 : nextAttempts,
                        lockUntil,
                        expiresAt: new Date(Date.now() + PW_LOCK_MS)
                    }
                },
                { upsert: true }
            );

            if (locked) {
                return res.status(429).json({
                    success: false,
                    error: 'pwlocked',
                    until: lockUntil.getTime(),
                    message: 'Too many wrong passwords. Password sign-in is paused for 15 minutes.'
                });
            }

            return res.status(401).json({
                success: false,
                left: PW_MAX_ATTEMPTS - nextAttempts,
                message: 'That phone number, email or password is not right.'
            });
        }

        if (attemptRec) {
            await ClientAuthOtp.deleteOne({ _id: attemptRec._id });
        }

        const token = generateToken(user.id);
        const userData = await buildClientUserData(user);
        return res.status(200).json({
            success: true,
            token,
            data: { ...userData, token }
        });
    } catch (error) {
        console.error('portalPasswordLogin error:', error);
        return res.status(500).json({
            success: false,
            message: 'Sign in failed.'
        });
    }
};

// POST /api/v1/auth/otp/reset-password
const resetPortalPassword = async (req, res) => {
    try {
        const { resetToken, newPassword } = req.body;
        if (!resetToken || !newPassword) {
            return res.status(400).json({
                success: false,
                message: 'Reset token and new password are required.'
            });
        }

        let decoded;
        try {
            decoded = jwt.verify(resetToken, getJwtSecret());
        } catch {
            return res.status(401).json({
                success: false,
                message: 'Reset session timed out. Please verify your code again.'
            });
        }

        if (decoded.purpose !== 'resq2025_reset' || !decoded.userId) {
            return res.status(401).json({ success: false, message: 'Invalid reset token.' });
        }

        const pw = String(newPassword);
        if (pw.length < 8 || pw.length > 128) {
            return res.status(400).json({
                success: false,
                message: 'Password must be between 8 and 128 characters.'
            });
        }

        const user = await User.findOne({ id: decoded.userId }).select('+password');
        if (!user) {
            return res.status(404).json({ success: false, message: 'Account not found.' });
        }

        user.password = pw;
        user.email_verified = true;
        await user.save();

        await ClientAuthOtp.deleteMany({
            destination: { $in: [user.email, user.phone_number].filter(Boolean) },
            purpose: 'login'
        });

        const token = generateToken(user.id);
        const userData = await buildClientUserData(user);
        return res.status(200).json({
            success: true,
            token,
            data: { ...userData, token }
        });
    } catch (error) {
        console.error('resetPortalPassword error:', error);
        return res.status(500).json({
            success: false,
            message: 'Could not reset password.'
        });
    }
};

module.exports = {
    sendPortalOtp,
    verifyPortalOtp,
    completePortalSetup,
    portalPasswordLogin,
    resetPortalPassword
};
