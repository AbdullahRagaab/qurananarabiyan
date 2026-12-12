// Daily digest test: one combined notification per student per day, idempotent.
// Runs the real server against an in-memory Mongo, seeds a paid student with a lesson
// and a revision due, an unpaid student, and an unpaid student whose fee reminder is
// still inside the every-4-days window.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import mongoose from 'mongoose';

const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri('quran_academy');
const PORT = 5056;
const BASE = `http://127.0.0.1:${PORT}`;

const env = {
  ...process.env,
  PORT: String(PORT),
  MONGO_URI: uri,
  JWT_SECRET: 'test-secret-123',
  ADMIN_EMAIL: 'admin@test.local',
  ADMIN_PASSWORD: 'adminpass1',
  ADMIN_NAME: 'Admin Test',
  APP_TIMEZONE: 'Africa/Cairo',
  REVISION_DAYS: '14',
  OVERDUE_ALERT_DAYS: '14',
  FEE_GRACE_DAY: '3',
  FEE_REMIND_DAYS: '4',
  FEE_MAX_REMINDERS: '4',
  VODAFONE_CASH_NUMBER: '01000000000',
  PUBLIC_SITE_URL: 'http://localhost:5173',
};
delete env.REMINDER_AUTO;

const srv = spawn('node', ['src/index.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
srv.stdout.on('data', (d) => (log += d));
srv.stderr.on('data', (d) => (log += d));

const results = [];
const check = (name, cond, extra = '') => {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'} - ${name}${extra ? ' :: ' + extra : ''}`);
};
const req = async (path, { method = 'GET', body, token } = {}) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

try {
  // wait for the API
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + '/api/health');
      if (r.ok) break;
    } catch {}
    await sleep(500);
  }

  await mongoose.connect(uri);
  const User = (await import('../src/models/User.js')).default;
  const Session = (await import('../src/models/Session.js')).default;
  const SurahMemo = (await import('../src/models/SurahMemo.js')).default;
  const Subscription = (await import('../src/models/Subscription.js')).default;
  const PaymentReminder = (await import('../src/models/PaymentReminder.js')).default;
  const DigestLog = (await import('../src/models/DigestLog.js')).default;
  const { todayTz } = await import('../src/services/memorization.js');
  const { currentMonthTz } = await import('../src/services/access.js');
  const { monthAr } = await import('../src/helpers/labels.js');

  const today = todayTz();
  const month = currentMonthTz();
  const daysAgo = (n) => new Date(Date.parse(today + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);

  const teacher = await User.create({ name: 'TEST معلم', email: 't@test.local', passwordHash: 'x', role: 'teacher' });
  const a = await User.create({ name: 'TEST طالب مدفوع', email: 'a@test.local', passwordHash: 'x', role: 'student' });
  const b = await User.create({ name: 'TEST طالب غير مدفوع', email: 'b@test.local', passwordHash: 'x', role: 'student' });
  const c = await User.create({ name: 'TEST طالب اتذكّر', email: 'c@test.local', passwordHash: 'x', role: 'student' });

  const admin = await User.findOne({ role: 'admin' });
  await Subscription.create({ student: a._id, month, amount: 500, method: 'vodafone_cash', status: 'confirmed', reviewedBy: admin ? admin._id : teacher._id, reviewedAt: new Date() });
  // a revision that is due today (30 days since the last revision) and one overdue enough for the alert
  await SurahMemo.create({ student: a._id, surah: 67, status: 'memorized', memorizedAt: daysAgo(40), lastRevisedAt: daysAgo(30) });
  await SurahMemo.create({ student: a._id, surah: 68, status: 'memorized', memorizedAt: daysAgo(20), lastRevisedAt: daysAgo(16) });
  await Session.create({ title: 'حلقة التجويد', teacher: teacher._id, students: [a._id], date: today, time: '18:00' });
  // c already got a fee reminder today, so the every-4-days rule must keep him out
  await PaymentReminder.create({ student: c._id, month, count: 1, lastSentAt: new Date(), lastBy: 'auto' });

  const login = await req('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'adminpass1' } });
  check('admin login', login.status === 200 && !!login.data.token, `status ${login.status}`);

  const first = await req('/api/reminders/run', { method: 'POST', body: { digest: true }, token: login.data.token });
  const d1 = first.data;
  check('digest run ok', first.status === 200 && d1.ok === true, JSON.stringify(d1).slice(0, 160));
  check('two students got a digest (paid + unpaid), the already-reminded one did not', d1.digests?.length === 2, JSON.stringify(d1.digests?.map((x) => x.student)));

  const aDigest = (d1.digests || []).find((x) => x.student === 'TEST طالب مدفوع');
  const bDigest = (d1.digests || []).find((x) => x.student === 'TEST طالب غير مدفوع');
  check('paid student got lesson + revision in one message', !!aDigest && aDigest.parts.some((p) => p.startsWith('مراجعة متأخرة')) && aDigest.parts.some((p) => p.startsWith('حصة')), JSON.stringify(aDigest?.parts));
  check('unpaid student got the subscription line', !!bDigest && bDigest.parts.some((p) => p.startsWith('اشتراك')), JSON.stringify(bDigest?.parts));

  const logs = await DigestLog.find({ date: today });
  check('one digest log row per student', logs.length === 2, `rows ${logs.length}`);
  const aLog = logs.find((l) => String(l.user) === String(a._id));
  check('message text carries the surah name and the lesson', !!aLog && aLog.body.includes('الملك') && aLog.body.includes('حلقة التجويد'), aLog?.body);
  check('fee month name is in the message', !!logs.find((l) => String(l.user) === String(b._id))?.body.includes(monthAr(month)), logs.find((l) => String(l.user) === String(b._id))?.body);

  const second = await req('/api/reminders/run', { method: 'POST', body: { digest: true }, token: login.data.token });
  check('a second run the same day sends nothing', (second.data.digests || []).length === 0 && second.data.sent === 0, JSON.stringify({ skipped: second.data.skipped, digests: second.data.digests?.length, sent: second.data.sent }));
  const logsAfter = await DigestLog.countDocuments({ date: today });
  check('no extra digest row after the second run', logsAfter === 2, `rows ${logsAfter}`);

  const aAfter = await User.findById(a._id);
  check('revision marker moved to today', aAfter.revisionRemindedAt === today, aAfter.revisionRemindedAt);
  const cRemind = await PaymentReminder.findOne({ student: c._id, month });
  check('fee reminder counter untouched for the student inside the 4-day window', cRemind.count === 1, `count ${cRemind.count}`);

  const old = await req('/api/reminders/run', { method: 'POST', body: { hours: 24 }, token: login.data.token });
  check('the old per-item run still works for the admin button', old.status === 200 && old.data.windowHours === 24, JSON.stringify(old.data).slice(0, 120));
} catch (e) {
  check('test crashed', false, e.message);
} finally {
  await mongoose.disconnect().catch(() => {});
  srv.kill();
  await mongo.stop();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) console.log('server log tail:\n' + log.split('\n').slice(-15).join('\n'));
  process.exit(failed.length ? 1 : 0);
}
