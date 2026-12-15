const mongoose = require('mongoose');

const clientAuthOtpSchema = new mongoose.Schema(
    {
        destination: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },
        channel: {
            type: String,
            enum: ['email', 'phone'],
            required: true,
            default: 'email'
        },
        purpose: {
            type: String,
            enum: ['auth', 'reset', 'login'],
            required: true,
            default: 'auth'
        },
        role: {
            type: String,
            enum: ['Patient', 'DiagnosticProvider'],
            required: true,
            default: 'Patient'
        },
        codeHash: {
            type: String,
            default: null
        },
        attempts: {
            type: Number,
            default: 0
        },
        resends: {
            type: Number,
            default: 0
        },
        resendAt: {
            type: Date,
            default: null
        },
        lockUntil: {
            type: Date,
            default: null
        },
        lockCount: {
            type: Number,
            default: 0
        },
        expiresAt: {
            type: Date,
            required: true,
            index: { expires: 0 }
        }
    },
    { timestamps: true }
);

clientAuthOtpSchema.index({ destination: 1, purpose: 1, role: 1 }, { unique: true });

module.exports =
    mongoose.models.ClientAuthOtp || mongoose.model('ClientAuthOtp', clientAuthOtpSchema);
