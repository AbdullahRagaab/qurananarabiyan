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

dotenv.config();

const app = express();

const origins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true, name: 'quran-academy-api' }));

app.get('/api/config', (req, res) => {
  res.json({
    vodafoneCashNumber: process.env.VODAFONE_CASH_NUMBER || '',
    instapayHandle: process.env.INSTAPAY_HANDLE || '',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/reports', reportRoutes);

app.use((req, res) => res.status(404).json({ message: 'المسار مش موجود' }));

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
  .then(() => app.listen(port, () => console.log(`API listening on port ${port}`)))
  .catch((e) => {
    console.error('Startup failed:', e.message);
    process.exit(1);
  });
