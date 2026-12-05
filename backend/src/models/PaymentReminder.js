import mongoose from 'mongoose';

// One row per student + month: how many fee reminders went out, and when the last one did.
const paymentReminderSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    month: { type: String, required: true }, // YYYY-MM
    count: { type: Number, default: 0 },
    lastSentAt: { type: Date, default: null },
    lastBy: { type: String, enum: ['auto', 'admin'], default: 'auto' },
  },
  { timestamps: true }
);

paymentReminderSchema.index({ student: 1, month: 1 }, { unique: true });

export default mongoose.model('PaymentReminder', paymentReminderSchema);
