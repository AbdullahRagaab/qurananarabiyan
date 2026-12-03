import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    month: { type: String, required: true }, // YYYY-MM
    plan: { type: String, default: 'شهري' },
    amount: { type: Number, required: true },
    method: { type: String, enum: ['vodafone_cash', 'instapay'], required: true },
    screenshot: { type: String, required: true }, // base64 data URL of the transfer receipt
    status: { type: String, enum: ['pending', 'confirmed', 'rejected'], default: 'pending' },
    adminNote: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

subscriptionSchema.index({ student: 1, month: 1 }, { unique: true });

export default mongoose.model('Subscription', subscriptionSchema);
