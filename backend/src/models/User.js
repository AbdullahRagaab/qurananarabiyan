import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['student', 'teacher', 'admin'], default: 'student' },
    phone: { type: String, trim: true, default: '' },
    // WhatsApp number of the parent/guardian, used only for the monthly parent report link.
    guardianPhone: { type: String, trim: true, default: '' },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // The teacher's own transfer numbers. The student pays the teacher he is linked to, so a
    // teacher who leaves the academy numbers empty falls back to the academy's numbers.
    payWallet: { type: String, trim: true, default: '' },
    payInstapay: { type: String, trim: true, default: '' },
    // Profile photo as a small compressed data URL. Teachers and admins only.
    photo: { type: String, default: '' },
    // Short bio shown next to the teacher's name (teachers only).
    bio: { type: String, trim: true, default: '', maxlength: 400 },
    active: { type: Boolean, default: true },
    // Self-registered students wait for the admin. Accounts created before this field existed count as approved.
    approval: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'approved' },
    // Registration answers (shown to the admin before approving).
    age: { type: Number, default: null },
    quranLevel: { type: String, enum: ['', 'beginner', 'intermediate', 'advanced'], default: '' },
    heardFrom: { type: String, trim: true, default: '' },
    regNotes: { type: String, trim: true, default: '' },
    revisionRemindedAt: { type: String, default: '' }, // YYYY-MM-DD of the last revision digest
    // Bumped on logout and on password change: every older token stops working.
    tokenVersion: { type: Number, default: 0 },
    // Set when the admin issues a temporary password: the next login must change it first.
    mustChangePassword: { type: Boolean, default: false },
    // A temporary password works once and only for a few days.
    tempPasswordUsedAt: { type: Date, default: null },
    tempPasswordExpiresAt: { type: Date, default: null },
    // Login lock: five wrong passwords lock the account for 15 minutes, stored in the
    // database so a restart or a deploy cannot reset it.
    failedLogins: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, active: 1, approval: 1 });
userSchema.index({ teacher: 1 });

export default mongoose.model('User', userSchema);
