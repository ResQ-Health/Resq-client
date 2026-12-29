const mongoose = require('mongoose');
const { nanoid } = require('nanoid');

const patientConsultSchema = new mongoose.Schema({
    id: { type: String, default: () => `con-${nanoid(8)}`, unique: true, required: true },
    access_key: { type: String, default: () => nanoid(18), required: true },
    patient_id: { type: String, default: null, index: true },
    booking_id: { type: String, default: null },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: null, trim: true },
    concern: { type: String, required: true, trim: true, maxlength: 2000 },
    when: { type: String, enum: ['morning', 'afternoon', 'evening', 'any'], default: 'any' },
    status: { type: String, enum: ['waiting', 'called', 'missed', 'cancelled'], default: 'waiting' },
    callBy: { type: String, required: true },
    outcome: { type: String, default: null },
    doctorName: { type: String, default: null },
    summary: { type: String, default: null },
    letter: { type: mongoose.Schema.Types.Mixed, default: null }
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

patientConsultSchema.index({ patient_id: 1, created_at: -1 });

module.exports = mongoose.models.PatientConsult || mongoose.model('PatientConsult', patientConsultSchema);
