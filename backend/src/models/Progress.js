import mongoose from 'mongoose';

const progressSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', default: null },
    date: { type: String, required: true }, // YYYY-MM-DD
    type: { type: String, enum: ['hifz', 'revision', 'tajweed', 'attendance'], required: true },
    surah: { type: String, default: '' },
    fromAyah: { type: Number, default: null },
    toAyah: { type: Number, default: null },
    grade: { type: Number, min: 1, max: 10, default: null },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Progress', progressSchema);
