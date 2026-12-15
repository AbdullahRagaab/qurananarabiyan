import mongoose from 'mongoose';

// One row per device that installed the app. The device id lives in the browser, and it is
// unique here: a phone that installs twice, or that sends both the install event and its own
// standalone launch, is still one install.
const installSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true },
    // 'event' when the browser said the app was installed, 'standalone' when the app opened on
    // its own screen. iPhone never sends the event, so its installs are only ever 'standalone'.
    source: { type: String, default: 'event' },
    platform: { type: String, default: 'other' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

installSchema.index({ createdAt: -1 });

export default mongoose.model('Install', installSchema);
