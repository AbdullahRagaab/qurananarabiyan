import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The student's name as it was at submit time: a money record stays readable after the
    // account is deleted, instead of turning into a nameless row.
    studentName: { type: String, default: '' },
    // The teacher this transfer belongs to, and his name as it was at submit time: the row
    // keeps its owner even if the student later picks another teacher.
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    teacherName: { type: String, default: '' },
    month: { type: String, required: true }, // YYYY-MM
    plan: { type: String, default: 'شهري' },
    amount: { type: Number, required: true },
    method: { type: String, enum: ['vodafone_cash', 'instapay'], required: true },
    // Private Cloudinary receipt: only the public id is stored; the API signs short-lived URLs.
    receiptPublicId: { type: String, default: '' },
    // Legacy public Cloudinary URL (older uploads, before authenticated delivery).
    screenshotUrl: { type: String, default: '' },
    // Legacy/fallback: inline data URL, used only when Cloudinary is not configured.
    screenshot: { type: String, default: '' },
    screenshotBytes: { type: Number, default: null },
    // What the student says about the transfer.
    senderNumber: { type: String, default: '' },
    reference: { type: String, default: '' },
    paidAt: { type: String, default: '' }, // YYYY-MM-DDTHH:mm as typed by the student
    // Snapshot of the plan price at submit time, so the admin can see a mismatch.
    expectedAmount: { type: Number, default: null },
    amountMatches: { type: Boolean, default: null },
    // Money received so far for the month. A transfer smaller than the package is kept as a
    // partial payment instead of being refused, and a later top-up adds to it.
    paidTotal: { type: Number, default: 0 },
    // The transfer currently waiting for review, counted separately until someone confirms it.
    pendingAmount: { type: Number, default: 0 },
    // A transfer under half the package price is flagged so the admin looks at it himself.
    lowFlag: { type: Boolean, default: false },
    // Every transfer of the month, kept in order, so a top-up never overwrites the receipt
    // that came before it.
    transfers: [{
      amount: { type: Number, default: 0 },
      receiptPublicId: { type: String, default: '' },
      senderNumber: { type: String, default: '' },
      reference: { type: String, default: '' },
      paidAt: { type: String, default: '' },
      at: { type: Date, default: Date.now },
    }],
    // pending: a transfer is waiting for review. partial: money arrived but the month is not
    // covered yet. confirmed: the month is covered and active.
    status: { type: String, enum: ['pending', 'partial', 'confirmed', 'rejected', 'void'], default: 'pending' },
    adminNote: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

subscriptionSchema.index({ student: 1, month: 1 }, { unique: true });
subscriptionSchema.index({ teacher: 1, status: 1 });

// No code path may confirm a payment on its own: confirmed always carries the admin who
// did it. The amount check stays a warning on the row, never a decision.
subscriptionSchema.pre('save', function confirmNeedsReviewer(next) {
  if (this.status === 'confirmed' && !this.reviewedBy) {
    return next(new Error('التأكيد يحتاج مراجعًا'));
  }
  return next();
});

export default mongoose.model('Subscription', subscriptionSchema);
