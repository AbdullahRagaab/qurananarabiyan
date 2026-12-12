import mongoose from 'mongoose';

const progressSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', default: null },
    date: { type: String, required: true }, // YYYY-MM-DD
    type: { type: String, enum: ['hifz', 'revision', 'tajweed', 'attendance'], required: true },
    surah: { type: String, default: '' },
    surahNo: { type: Number, min: 1, max: 114, default: null },
    pages: { type: Number, min: 0, max: 604, default: null }, // pages memorized in this class
    fromAyah: { type: Number, default: null },
    toAyah: { type: Number, default: null },
    grade: { type: Number, min: 1, max: 10, default: null },
    // Attendance only: a class mark is present or absent. Rows written before absence was
    // recorded carry no status, and they all meant present.
    status: { type: String, enum: ['present', 'absent'], default: 'present' },
    // Attendance only: 'auto' when the student pressed «دخول الحصة» himself, 'manual' when a
    // teacher or the admin set it. An automatic mark keeps the moment he came in.
    source: { type: String, enum: ['auto', 'manual'], default: 'manual' },
    joinedAt: { type: Date, default: null },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

progressSchema.index({ student: 1, date: -1 });
progressSchema.index({ teacher: 1, date: -1 });

export default mongoose.model('Progress', progressSchema);
