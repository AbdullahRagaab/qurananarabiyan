import mongoose from 'mongoose';

// One row per student + surah: where the student is with that surah.
const surahMemoSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    surah: { type: Number, min: 1, max: 114, required: true },
    status: { type: String, enum: ['learning', 'memorized'], default: 'learning' },
    memorizedAt: { type: String, default: '' }, // YYYY-MM-DD
    lastRevisedAt: { type: String, default: '' }, // YYYY-MM-DD
  },
  { timestamps: true }
);

surahMemoSchema.index({ student: 1, surah: 1 }, { unique: true });

export default mongoose.model('SurahMemo', surahMemoSchema);
