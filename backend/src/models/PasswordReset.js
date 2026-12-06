import mongoose from 'mongoose';

// One row per "I forgot my password" request. The admin answers it by issuing a
// temporary password; the row keeps who answered and when.
const passwordResetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    identifier: { type: String, default: '' }, // what the person typed (e-mail or phone)
    status: { type: String, enum: ['pending', 'issued', 'dismissed'], default: 'pending' },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    handledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

passwordResetSchema.index({ status: 1, createdAt: -1 });
passwordResetSchema.index({ user: 1, status: 1 });

export default mongoose.model('PasswordReset', passwordResetSchema);
