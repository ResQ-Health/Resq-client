// Validation middleware using Zod
const { z } = require('zod');
const { normalizePhoneNumber } = require('../utils/phoneNumber');

// User registration schema
const registerSchema = z.object({
    full_name: z.string().min(2, { message: 'Full name must be at least 2 characters long' }),
    email: z.string().email({ message: 'Invalid email address' }),
    password: z.string().min(6, { message: 'Password must be at least 6 characters long' }),
    phone_number: z.string().optional().or(z.literal('')).transform(val => val === '' ? undefined : val),
    user_type: z.enum(['Patient', 'Clinician', 'DiagnosticProvider'], {
        message: 'User type must be one of: Patient, Clinician, DiagnosticProvider'
    }),
    metadata: z.record(z.any()).optional()
}).superRefine((data, context) => {
    if (!data.phone_number) {
        context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['phone_number'],
            message: 'Phone number is required for all account types'
        });
    }

    if (data.phone_number && !/^\+[1-9]\d{7,14}$/.test(data.phone_number)) {
        context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['phone_number'],
            message: 'Phone number must use international format, including its country calling code'
        });
    }
});

// Provider registration schema
const providerSchema = z.object({
    provider_name: z.string().min(2, { message: 'Provider name must be at least 2 characters long' }),
    work_email: z.string().email({ message: 'Invalid work email address' }),
    work_phone: z.string().min(10, { message: 'Work phone number is required' }).regex(/^\+[1-9]\d{7,14}$/, {
        message: 'Work phone number must use international format, including its country calling code'
    }),
    password: z.string().min(6, { message: 'Password must be at least 6 characters long' }),
    user_type: z.literal('DiagnosticProvider').optional(),
    metadata: z.record(z.any()).optional()
});

// User login schema (supports email or phone number via identifier, email, or phone_number)
const loginSchema = z.object({
    identifier: z.string().trim().optional(),
    email: z.string().trim().optional(),
    phone_number: z.string().trim().optional(),
    password: z.string().min(1, { message: 'Password is required' })
}).superRefine((data, context) => {
    const raw = (data.identifier || data.email || data.phone_number || '').trim();
    if (!raw) {
        context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['identifier'],
            message: 'Email address or phone number is required'
        });
        return;
    }

    const isEmail = raw.includes('@');
    if (isEmail) {
        const emailCheck = z.string().email().safeParse(raw);
        if (!emailCheck.success) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['email'],
                message: 'Please enter a valid email address or phone number'
            });
        }
    } else if (!normalizePhoneNumber(raw)) {
        context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['phone_number'],
            message: 'Please enter a valid email address or phone number'
        });
    }
});

// OTP verification schema
const otpVerificationSchema = z.object({
    email: z.string().email({ message: 'Invalid email address' }),
    otp: z.string().length(6, { message: 'OTP must be 6 digits' }).regex(/^\d+$/, { message: 'OTP must contain only digits' })
});

// Resend OTP schema
const resendOtpSchema = z.object({
    email: z.string().email({ message: 'Invalid email address' })
});

// OAuth login schema
const oauthLoginSchema = z.object({
    idToken: z.string().min(1, { message: 'ID token is required' }),
    provider: z.enum(['google', 'facebook', 'apple'], {
        message: 'Provider must be one of: google, facebook, apple'
    }),
    email: z.string().email({ message: 'Invalid email address' }).optional(),
    name: z.string().optional(),
    photoURL: z.string().url({ message: 'Invalid photo URL' }).optional().or(z.literal('')),
    phoneNumber: z.string().optional()
});

// Forgot password schema
const forgotPasswordSchema = z.object({
    email: z.string().email({ message: 'Invalid email address' })
});

// Reset password schema
const resetPasswordSchema = z.object({
    token: z.string().min(1, { message: 'Reset token is required' }),
    newPassword: z.string().min(6, { message: 'Password must be at least 6 characters long' })
});

// Exclusive offers schema
const exclusiveOffersSchema = z.object({
    email: z.string().email({ message: 'Invalid email address' })
});

// Middleware to validate request body
const validate = (schema) => (req, res, next) => {
    try {
        schema.parse(req.body);
        next();
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: error.errors || error.message
        });
    }
};

module.exports = {
    validateRegister: validate(registerSchema),
    validateLogin: validate(loginSchema),
    validateProviderRegister: validate(providerSchema),
    validateOtpVerification: validate(otpVerificationSchema),
    validateResendOtp: validate(resendOtpSchema),
    validateOAuthLogin: validate(oauthLoginSchema),
    validateForgotPassword: validate(forgotPasswordSchema),
    validateResetPassword: validate(resetPasswordSchema),
    validateExclusiveOffers: validate(exclusiveOffersSchema)
}; 