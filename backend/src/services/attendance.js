// Attendance window and the academy's wall clock.
//
// A class's date and time are entered in the academy's own timezone, so "6:00 PM" means
// 6:00 PM in Cairo, not UTC. The window below is the only place the app decides whether a
// student may still record a join.
import Progress from '../models/Progress.js';
import Session from '../models/Session.js';

const TZ = process.env.APP_TIMEZONE || 'Africa/Cairo';

// Offset of the academy's timezone at a given instant, in minutes east of UTC.
function tzOffsetMinutes(at) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return (asUTC - at.getTime()) / 60000;
}

// The UTC instant of a wall-clock date + time in the academy's timezone.
export function academyInstant(dateStr, timeStr) {
  const guess = Date.parse(`${dateStr}T${timeStr}:00Z`);
  if (Number.isNaN(guess)) return NaN;
  return guess - tzOffsetMinutes(new Date(guess)) * 60000;
}

// A class takes attendance from 15 minutes before it starts until it ends.
export function joinWindow(session) {
  const start = academyInstant(session.date, session.time);
  if (Number.isNaN(start)) return null;
  const minutes = Number(session.durationMin) || 60;
  return { opens: start - 15 * 60000, closes: start + minutes * 60000 };
}

// A mark whose class was deleted is not attendance of anything: the class list is the only
// place an attendance record can be read from, so an orphan can only inflate a report.
// Marks written before a class kept its own attendance carry no class at all and stay.
export async function pruneOrphanMarks() {
  const ids = (await Session.find({}).select('_id').lean()).map((s) => s._id);
  const res = await Progress.deleteMany({ type: 'attendance', session: { $ne: null, $nin: ids } });
  return res.deletedCount || 0;
}

// A class that has finished is done, whether or not somebody pressed «تمت»: a scheduled
// class whose end is behind us is reported as done, so the reports count classes that
// actually happened. A cancelled class stays cancelled.
export function effectiveStatus(session, now = Date.now()) {
  const stored = (session && session.status) || 'scheduled';
  if (stored !== 'scheduled') return stored;
  const w = joinWindow(session);
  if (!w) return stored;
  return now > w.closes ? 'done' : stored;
}

export function withinJoinWindow(session, now = Date.now()) {
  const w = joinWindow(session);
  return !!w && now >= w.opens && now <= w.closes;
}
