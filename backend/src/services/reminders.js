import Session from '../models/Session.js';
import User from '../models/User.js';
import ReminderLog from '../models/ReminderLog.js';
import { notifyUser } from './notify.js';
import { paidStudentIds } from './access.js';
import { runRevisionTick } from './memorization.js';
import { runFeesTick } from './fees.js';

const TZ = process.env.APP_TIMEZONE || 'Africa/Cairo';

function nowInTz() {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p = Object.fromEntries(fmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Minutes from now until the session starts (negative = already started).
export function minutesUntil(session) {
  const now = Date.parse(nowInTz() + ':00Z');
  const at = Date.parse(`${session.date}T${session.time}:00Z`);
  if (Number.isNaN(at)) return null;
  return Math.round((at - now) / 60000);
}

export function fmtSessionWhen(session) {
  return `${session.date} - ${session.time}`;
}

// Finds scheduled sessions inside the reminder window and pushes one reminder per
// student (push only). Safe to call repeatedly: ReminderLog dedupes.
export async function runReminderTick({ hours, force = false } = {}) {
  const windowHours = Number(hours || process.env.REMINDER_HOURS || 24);
  const out = { windowHours, checked: 0, sent: 0, skipped: 0, sessions: [] };
  const now = new Date();
  const todayStr = nowInTz().slice(0, 10);
  const sessions = await Session.find({ status: 'scheduled', date: { $gte: todayStr } })
    .populate('teacher', 'name email')
    .populate('students', 'name email');
  out.checked = sessions.length;
  const paid = await paidStudentIds();
  let everyone = null; // paid students, loaded once, for classes created without picking students

  for (const session of sessions) {
    const mins = minutesUntil(session);
    if (mins === null || mins < 0 || mins > windowHours * 60) continue;
    // Only students with a confirmed subscription this month get a reminder (and the class link).
    // A class created without picking students is for every subscribed student - same rule as the class list.
    let recipients;
    if ((session.students || []).length) {
      recipients = session.students.filter((s) => s && s.email && paid.has(String(s._id)));
    } else {
      if (everyone === null) {
        everyone = paid.size
          ? await User.find({ _id: { $in: [...paid] }, role: 'student', active: true, approval: { $ne: 'rejected' } }).select('name email')
          : [];
      }
      recipients = everyone;
    }
    let sentForSession = 0;
    for (const student of recipients) {
      if (!force) {
        const seen = await ReminderLog.findOne({ session: session._id, user: student._id, channel: 'push' });
        if (seen) {
          out.skipped += 1;
          continue;
        }
      }
      const res = await notifyUser(student, {
        title: `تذكير بحصة ${session.title}`,
        body: session.meetingLink
          ? `الحصة ${fmtSessionWhen(session)} - المعلم ${session.teacher?.name || '-'} - رابط الحصة: ${session.meetingLink}`
          : `الحصة ${fmtSessionWhen(session)} - المعلم ${session.teacher?.name || '-'}`,
        url: '/',
        tag: `session-${session._id}`,
      });
      if (res.push > 0) {
        await ReminderLog.findOneAndUpdate(
          { session: session._id, user: student._id, channel: 'push' },
          { ok: true, detail: `push:${res.push}` },
          { upsert: true }
        );
        sentForSession += 1;
        out.sent += 1;
      } else if (res.pushFailed > 0) {
        await ReminderLog.findOneAndUpdate(
          { session: session._id, user: student._id, channel: 'push' },
          { ok: false, detail: 'push-failed' },
          { upsert: true }
        );
      }
    }
    if (sentForSession > 0) out.sessions.push({ id: String(session._id), title: session.title, recipients: sentForSession });
  }
  try {
    Object.assign(out, await runRevisionTick({ force }));
  } catch (e) {
    console.error('[reminders] revision tick failed:', e.message);
  }
  try {
    Object.assign(out, await runFeesTick({ force }));
  } catch (e) {
    console.error('[reminders] fee tick failed:', e.message);
  }
  return out;
}

let timer = null;
export function startReminderScheduler() {
  if (timer) return;
  const everyMin = Number(process.env.REMINDER_TICK_MINUTES || 10);
  const tick = () =>
    runReminderTick()
      .then((r) => {
        if (r.sent) console.log(`[reminders] sent ${r.sent} reminders`);
      })
      .catch((e) => console.error('[reminders] tick failed:', e.message));
  setTimeout(tick, 20000);
  timer = setInterval(tick, everyMin * 60 * 1000);
  if (timer.unref) timer.unref();
  console.log(`[reminders] scheduler every ${everyMin} min, window ${process.env.REMINDER_HOURS || 24}h`);
}
