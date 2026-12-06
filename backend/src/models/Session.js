import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    students: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    date: { type: String, required: true }, // YYYY-MM-DD
    time: { type: String, required: true }, // HH:mm
    durationMin: { type: Number, default: 60 },
    meetingLink: { type: String, default: '', trim: true }, // the class's Google Meet link (shown to students)
    room: { type: String, default: '' }, // legacy: old in-site Jitsi rooms, no longer created
    status: { type: String, enum: ['scheduled', 'done', 'cancelled'], default: 'scheduled' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

sessionSchema.index({ date: 1 });
sessionSchema.index({ teacher: 1, date: 1 });
sessionSchema.index({ status: 1, date: 1 });

export default mongoose.model('Session', sessionSchema);
