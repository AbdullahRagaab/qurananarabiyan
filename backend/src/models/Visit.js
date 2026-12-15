import mongoose from 'mongoose';

// One row per site open. The visitor id is a random value the browser keeps for itself, so
// ten opens from one phone count as one visitor without storing anything about the person
// (no IP, no device fingerprint). The signed-in account is kept only when there is one, so a
// visit can be tied to a student or a teacher when that person is already known.
const visitSchema = new mongoose.Schema(
  {
    visitorId: { type: String, required: true },
    path: { type: String, default: '/' },
    referrer: { type: String, default: '' },
    standalone: { type: Boolean, default: false },
    platform: { type: String, default: 'other' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

// The screen counts rows in a date range and distinct visitor ids, so both are indexed.
visitSchema.index({ createdAt: -1 });
visitSchema.index({ visitorId: 1, createdAt: -1 });

export default mongoose.model('Visit', visitSchema);
