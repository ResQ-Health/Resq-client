// Single-use Handoff Token model schema
const mongoose = require('mongoose');
const { nanoid } = require('nanoid');

const authHandoffTokenSchema = new mongoose.Schema({
    code: {
        type: String,
        required: true,
        unique: true,
        index: true,
        default: () => nanoid(48)
    },
    user_id: {
        type: String,
        required: true,
        index: true
    },
    target_role: {
        type: String,
        enum: ['patient', 'provider'],
        default: 'patient'
    },
    redirect_to: {
        type: String,
        trim: true,
        default: ''
    },
    used: {
        type: Boolean,
        default: false,
        index: true
    },
    used_at: {
        type: Date,
        default: null
    },
    expires_at: {
        type: Date,
        required: true,
        index: { expireAfterSeconds: 0 }
    },
    created_at: {
        type: Date,
        default: Date.now
    }
});

const AuthHandoffToken = mongoose.model('AuthHandoffToken', authHandoffTokenSchema);
module.exports = AuthHandoffToken;
