import mongoose from 'mongoose';

// One row per notification the API actually sent, so the admin can see what went out,
// to whom, and whether any device received it. Cron-only sends are not recorded here.
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, default: '' },
    role: { type: String, default: '' },
    title: { type: String, default: '' },
    body: { type: String, default: '' },
    url: { type: String, default: '' },
    tag: { type: String, default: '' },
    delivered: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    // Who the send was addressed to: 'students' | 'teachers' | 'all' for a broadcast, empty
    // for a single person. audienceTotal is how many people that audience had at the time.
    audience: { type: String, default: '' },
    audienceTotal: { type: Number, default: 0 },
  },
  { timestamps: true }
);

notificationSchema.index({ createdAt: -1 });

export default mongoose.model('Notification', notificationSchema);
