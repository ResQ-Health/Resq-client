const mongoose = require('mongoose');
const { nanoid } = require('nanoid');

const messageSchema = new mongoose.Schema({
    id: { type: String, default: () => nanoid(10), required: true },
    at: { type: String, default: () => new Date().toISOString() },
    from: { type: String, enum: ['you', 'resq'], required: true },
    text: { type: String, required: true, trim: true, maxlength: 4000 },
    photoName: { type: String, default: null }
}, { _id: false });

const patientSupportCaseSchema = new mongoose.Schema({
    id: { type: String, default: () => `sup-${nanoid(8)}`, unique: true, required: true },
    reference: { type: String, required: true, index: true },
    patient_id: { type: String, required: true, index: true },
    booking_id: { type: String, default: null, index: true },
    kind: { type: String, default: 'other' },
    title: { type: String, default: 'Support request', trim: true },
    note: { type: String, default: '', trim: true, maxlength: 4000 },
    photoName: { type: String, default: null },
    status: { type: String, enum: ['open', 'with_centre', 'resolved'], default: 'open' },
    resolution: { type: String, default: null },
    replyBy: { type: String, required: true },
    messages: { type: [messageSchema], default: [] },
    rating: { type: mongoose.Schema.Types.Mixed, default: null },
    reopenedAt: { type: String, default: null }
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

patientSupportCaseSchema.index({ patient_id: 1, updated_at: -1 });

module.exports = mongoose.models.PatientSupportCase || mongoose.model('PatientSupportCase', patientSupportCaseSchema);
