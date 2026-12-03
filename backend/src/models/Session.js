import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    students: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    date: { type: String, required: true }, // YYYY-MM-DD
    time: { type: String, required: true }, // HH:mm
    durationMin: { type: Number, default: 60 },
    meetingLink: { type: String, default: '', trim: true }, // optional external link (Zoom/Meet)
    room: { type: String, default: '' }, // Jitsi room name for the in-site video call
    status: { type: String, enum: ['scheduled', 'done', 'cancelled'], default: 'scheduled' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Session', sessionSchema);
