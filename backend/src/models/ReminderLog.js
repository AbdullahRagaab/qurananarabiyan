import mongoose from 'mongoose';

// One row per session + recipient + channel, so a reminder is never sent twice.
const reminderLogSchema = new mongoose.Schema(
  {
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    channel: { type: String, enum: ['push', 'email'], required: true },
    ok: { type: Boolean, default: false },
    detail: { type: String, default: '' },
  },
  { timestamps: true }
);

reminderLogSchema.index({ session: 1, user: 1, channel: 1 }, { unique: true });

export default mongoose.model('ReminderLog', reminderLogSchema);
