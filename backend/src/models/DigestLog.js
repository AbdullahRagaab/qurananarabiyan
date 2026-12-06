import mongoose from 'mongoose';

// One row per student per day: the single combined notification that went out.
// The unique index is what makes the daily digest idempotent - a second run the
// same day finds the row and sends nothing.
const digestLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true }, // YYYY-MM-DD in the academy timezone
    title: { type: String, default: '' },
    body: { type: String, default: '' },
    parts: { type: [String], default: [] }, // lesson / revision / fee
    push: { type: Number, default: 0 },
    ok: { type: Boolean, default: false },
  },
  { timestamps: true }
);

digestLogSchema.index({ user: 1, date: 1 }, { unique: true });

export default mongoose.model('DigestLog', digestLogSchema);
