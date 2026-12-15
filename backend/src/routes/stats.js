import { Router } from 'express';
import Visit from '../models/Visit.js';
import Install from '../models/Install.js';
import User from '../models/User.js';
import Session from '../models/Session.js';
import Subscription from '../models/Subscription.js';
import { authRequired, optionalAuth, requireRole } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

// How many people installed the app and how many opened the site. Two questions, two
// collections, no third-party analytics and no new service: everything stays in this database.
const router = Router();
const TZ = process.env.APP_TIMEZONE || 'Africa/Cairo';
const WINDOWS = [1, 7, 30, 90];
const DAYS = Math.max(...WINDOWS);
// A site older than the windows still gets a daily line: it reaches back to the launch day, up
// to this many days, so one very old install cannot make the chart unreadable.
const MAX_DAYS = 400;
const PLATFORMS = ['android', 'ios', 'desktop', 'other'];

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const platform = (v) => (PLATFORMS.includes(v) ? v : 'other');

// The page sends these while it is opening, so the answer goes out first and the row is
// written after it: a slow database can never hold up the app. Both routes are public,
// because a visitor who has not signed in is exactly who they count.
const writeLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 300,
  key: (req) => `stats:${req.ip}`,
  message: '',
});

router.post('/visit', writeLimit, optionalAuth, (req, res) => {
  res.status(204).end();
  const b = req.body || {};
  Visit.create({
    visitorId: text(b.visitorId, 64) || 'unknown',
    path: text(b.path, 200) || '/',
    referrer: text(b.referrer, 300),
    standalone: !!b.standalone,
    platform: platform(b.platform),
    user: req.user ? req.user._id : null,
  }).catch((e) => console.error('[stats] visit', e.message));
});

router.post('/install', writeLimit, optionalAuth, (req, res) => {
  res.status(204).end();
  const b = req.body || {};
  const deviceId = text(b.deviceId, 64);
  if (!deviceId) return;
  Install.updateOne(
    { deviceId },
    {
      $setOnInsert: {
        deviceId,
        source: b.source === 'standalone' ? 'standalone' : 'event',
        platform: platform(b.platform),
        user: req.user ? req.user._id : null,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  ).catch((e) => {
    // Two launches of the same new device can race the unique index. One row is still right.
    if (e.code !== 11000) console.error('[stats] install', e.message);
  });
});

// A day key in the academy's own timezone, so "today" on the screen is today in Cairo and a
// late-night visit does not fall into tomorrow.
const dayOf = (date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

function shiftDay(ymd, delta) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + delta * 86400000).toISOString().slice(0, 10);
}

// Midnight of a day in the academy's timezone, as a real instant. The server itself runs on
// UTC, so "today" cannot be read off the process clock.
function tzOffsetMs(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour) % 24,
    Number(parts.minute),
    Number(parts.second)
  );
  return asUtc - date.getTime();
}

function startOfDay(ymd) {
  const guess = new Date(`${ymd}T00:00:00Z`).getTime();
  let t = guess - tzOffsetMs(new Date(guess));
  t = guess - tzOffsetMs(new Date(t));
  return new Date(t);
}

// The admin's numbers. Nothing here is per-person: totals, distinct counts and a daily line.
// The totals never move with the period chosen on the screen; the periods are answered for all
// three windows at once, so switching between them needs no request.
router.get('/overview', authRequired, requireRole('admin'), async (req, res) => {
  try {
    const today = dayOf(new Date());
    const first = shiftDay(today, -(DAYS - 1));

    // The launch day: the first record of anything this screen counts — a visit, an install, an
    // account, a payment or a session. «منذ الانطلاق» reads from here, so the academy's own
    // records from before the visit counter existed stay inside the range instead of reading as
    // zero, and the range can never come out shorter than the 30-day window beside it.
    const [firstVisit, firstInstall, firstAccount, firstPayment, firstSession] = await Promise.all([
      Visit.findOne().sort({ createdAt: 1 }).select('createdAt').lean(),
      Install.findOne().sort({ createdAt: 1 }).select('createdAt').lean(),
      User.findOne({ role: { $in: ['student', 'teacher'] } }).sort({ createdAt: 1 }).select('createdAt').lean(),
      Subscription.findOne().sort({ createdAt: 1 }).select('createdAt').lean(),
      Session.findOne().sort({ date: 1 }).select('date').lean(),
    ]);
    const firstAt = [firstVisit?.createdAt, firstInstall?.createdAt, firstAccount?.createdAt, firstPayment?.createdAt]
      .filter(Boolean)
      .map((d) => new Date(d))
      .sort((a, b) => a - b)[0];
    const firstRecord = firstAt ? dayOf(firstAt) : today;
    const launch = firstSession?.date && firstSession.date < firstRecord ? firstSession.date : firstRecord;

    // The day the visit counter started. The chart draws a column per day of opens, so it starts
    // here: a launch day whose visits were never recorded would otherwise draw a row of empty
    // columns before the first real one.
    const countedAt = [firstVisit?.createdAt, firstInstall?.createdAt]
      .filter(Boolean)
      .map((d) => new Date(d))
      .sort((a, b) => a - b)[0];
    const countingStart = countedAt ? dayOf(countedAt) : today;

    // The windows always get their full length; a site older than them gets its whole history.
    const oldest = shiftDay(today, -(MAX_DAYS - 1));
    const chartFirst = countingStart < first ? (countingStart < oldest ? oldest : countingStart) : first;
    const since = startOfDay(chartFirst);

    const [installs, visits, visitors, installsToday, visitsToday, lastInstall, visitDays, installDays, installPlatforms, visitPlatforms] =
      await Promise.all([
        Install.countDocuments(),
        Visit.countDocuments(),
        Visit.aggregate([{ $group: { _id: '$visitorId' } }, { $count: 'n' }]),
        Install.countDocuments({ createdAt: { $gte: startOfDay(today) } }),
        Visit.countDocuments({ createdAt: { $gte: startOfDay(today) } }),
        Install.findOne().sort({ createdAt: -1 }).select('createdAt').lean(),
        Visit.aggregate([
          { $match: { createdAt: { $gte: since } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } },
        ]),
        Install.aggregate([
          { $match: { createdAt: { $gte: since } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } },
        ]),
        Install.aggregate([{ $group: { _id: '$platform', n: { $sum: 1 } } }]),
        Visit.aggregate([{ $group: { _id: '$platform', n: { $sum: 1 } } }]),
      ]);

    const visitMap = Object.fromEntries(visitDays.map((d) => [d._id, d.n]));
    const installMap = Object.fromEntries(installDays.map((d) => [d._id, d.n]));
    const days = [];
    const dayCount = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${chartFirst}T00:00:00Z`)) / 86400000) + 1;
    for (let i = 0; i < dayCount; i += 1) {
      const key = shiftDay(chartFirst, i);
      days.push({ date: key, visits: visitMap[key] || 0, installs: installMap[key] || 0 });
    }

    // One answer per period: opens, installs and distinct visitors inside that window. «all» is
    // the same answer read from the launch day, with no fixed length.
    const periods = {};
    await Promise.all(
      [...WINDOWS, 'all'].map(async (w) => {
        const from = w === 'all' ? startOfDay(launch) : startOfDay(shiftDay(today, -(w - 1)));
        const [v, i, u, registrations, pendingRegistrations, accounts, subscribers, sessions] = await Promise.all([
          Visit.countDocuments({ createdAt: { $gte: from } }),
          Install.countDocuments({ createdAt: { $gte: from } }),
          Visit.aggregate([{ $match: { createdAt: { $gte: from } } }, { $group: { _id: '$visitorId' } }, { $count: 'n' }]),
          // The funnel reads the academy's own records: the accounts created in the window,
          // and the students whose payment was confirmed in it. Nothing is counted twice.
          User.countDocuments({ createdAt: { $gte: from }, role: 'student' }),
          User.countDocuments({ createdAt: { $gte: from }, role: 'student', approval: 'pending' }),
          User.countDocuments({ createdAt: { $gte: from }, role: { $in: ['student', 'teacher'] } }),
          Subscription.distinct('student', { status: 'confirmed', createdAt: { $gte: from } }),
          Session.countDocuments({ date: { $gte: dayOf(from), $lte: today }, status: { $ne: 'cancelled' } }),
        ]);
        periods[w] = {
          visits: v,
          installs: i,
          visitors: u[0]?.n || 0,
          registrations,
          pendingRegistrations,
          accounts,
          subscribers: subscribers.length,
          sessions,
        };
      })
    );

    const byPlatform = PLATFORMS.map((name) => ({
      name,
      installs: installPlatforms.find((p) => p._id === name)?.n || 0,
      visits: visitPlatforms.find((p) => p._id === name)?.n || 0,
    }));

    res.json({
      // All-time figures. They do not change with the period on the screen.
      totals: {
        installs,
        visits,
        visitors: visitors[0]?.n || 0,
        installsToday,
        visitsToday,
      },
      periods,
      days,
      launch,
      countingStart,
      platforms: byPlatform,
      lastInstallAt: lastInstall?.createdAt || null,
    });
  } catch (e) {
    console.error('[stats] overview', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

export default router;


