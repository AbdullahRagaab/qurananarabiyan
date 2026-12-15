import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import sessionRoutes from './routes/sessions.js';
import subscriptionRoutes from './routes/subscriptions.js';
import progressRoutes from './routes/progress.js';
import reportRoutes from './routes/reports.js';
import notificationRoutes from './routes/notifications.js';
import dashboardRoutes from './routes/dashboard.js';
import reminderRoutes from './routes/reminders.js';
import backupRoutes from './routes/backup.js';
import memorizationRoutes from './routes/memorization.js';
import settingsRoutes from './routes/settings.js';
import passwordResetRoutes from './routes/passwordResets.js';
import statsRoutes from './routes/stats.js';
import { initPush, pushConfigured, publicKey } from './config/push.js';
import { cloudinaryConfigured } from './services/cloudinary.js';
import { absolutePhotoUrl } from './services/photos.js';
import { getPlanPrices } from './services/settings.js';
import { startReminderScheduler } from './services/reminders.js';
import { securityHeaders } from './middleware/security.js';
import { pruneOrphanMarks } from './services/attendance.js';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Render sits behind a proxy; needed for per-IP rate limits
app.use(securityHeaders);

// The app's own domains. They are the fallback when CORS_ORIGINS is missing, so a lost
// environment variable can never open the API to every site. The old name stays in the
// list because students still have the old link installed.
const OWN_ORIGINS = ['https://qurananarabiyan.vercel.app', 'https://quran-academy-black.vercel.app'];
const origins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({ origin: origins.length ? origins : OWN_ORIGINS }));
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (req, res) =>
  res.json({
    ok: true,
    name: 'qurananarabiyan-api',
    reminders: process.env.REMINDER_AUTO === 'on' ? 'auto' : 'manual',
    digest: 'daily',
  })
);

app.get('/api/config', async (req, res) => {
  res.json({
    vodafoneCashNumber: process.env.VODAFONE_CASH_NUMBER || '',
    instapayHandle: process.env.INSTAPAY_HANDLE || '',
    planPrices: await getPlanPrices(),
    pushPublicKey: publicKey(),
    pushConfigured: pushConfigured(),
    cloudinaryConfigured: cloudinaryConfigured(),
    video: { provider: 'meet' }, // each class carries its own Google Meet link
    reminderHours: Number(process.env.REMINDER_HOURS || 24),
    siteUrl: (process.env.PUBLIC_SITE_URL || 'https://qurananarabiyan.vercel.app').replace(/\/$/, ''),
  });
});

// Public teacher profiles: name, photo and bio only. Shown to visitors and students.
app.get('/api/teachers', async (req, res) => {
  try {
    const teachers = await User.find({ role: 'teacher', active: true, approval: { $nin: ['pending', 'rejected'] } })
      .select('name photo bio')
      .sort({ name: 1 })
      .lean();
    res.json({
      // Test accounts are labelled TEST (or [تجربة]) and never show on the public page.
      teachers: teachers
        .filter((t) => !/TEST|تجرب/i.test(String(t.name || '')))
        .map((t) => ({ _id: t._id, name: t.name, photoUrl: absolutePhotoUrl(req, t), bio: t.bio || '' })),
    });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/memorization', memorizationRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/password-resets', passwordResetRoutes);
// Installs and site opens: the public writes the app sends while it opens, and the admin's numbers.
app.use('/api/stats', statsRoutes);

app.use((req, res) => res.status(404).json({ message: 'المسار غير موجود' }));

async function seedAdmin() {
  const count = await User.countDocuments({ role: 'admin' });
  if (count > 0) return;
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !password) {
    console.warn('No admin exists and ADMIN_EMAIL/ADMIN_PASSWORD are not set - skipping admin seed');
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await User.create({
    name: process.env.ADMIN_NAME || 'Admin',
    email,
    passwordHash,
    role: 'admin',
    phone: process.env.ADMIN_PHONE || '',
  });
  console.log(`Admin account seeded: ${email}`);
}

const port = process.env.PORT || 5000;
connectDB()
  .then(seedAdmin)
  .then(async () => {
    try {
      const pruned = await pruneOrphanMarks();
      if (pruned) console.log(`[attendance] removed ${pruned} marks whose class no longer exists`);
    } catch (e) {
      console.error('[attendance] orphan prune failed:', e.message);
    }
    initPush();
    console.log(
      `[channels] push=${pushConfigured() ? 'on' : 'off'} cloudinary=${cloudinaryConfigured() ? 'on' : 'off'}`
    );
    // Automatic background reminders are paused (Dec 6 2026): the reminder cron is off and the
    // academy wants manual reminders only. Set REMINDER_AUTO=on in the Render environment to restore.
    if (process.env.REMINDER_AUTO === 'on') startReminderScheduler();
    else console.log('[reminders] automatic reminders off (manual only)');
  })
  .then(() => app.listen(port, () => console.log(`API listening on port ${port}`)))
  .catch((e) => {
    console.error('Startup failed:', e.message);
    process.exit(1);
  });
