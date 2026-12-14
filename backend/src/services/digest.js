import Session from '../models/Session.js';
import User from '../models/User.js';
import SurahMemo from '../models/SurahMemo.js';
import Subscription from '../models/Subscription.js';
import PaymentReminder from '../models/PaymentReminder.js';
import ReminderLog from '../models/ReminderLog.js';
import DigestLog from '../models/DigestLog.js';
import { notifyUser } from './notify.js';
import { currentMonthTz, paidStudentIds } from './access.js';
import { isDue, reviewToday, todayTz, overdueAlertDays } from './memorization.js';
import { feeGraceDay, feeRemindEveryDays, feeMaxReminders } from './fees.js';
import { monthAr } from '../helpers/labels.js';

// One notification per student per day, covering everything that is due that day:
// today's lesson, the revisions due (and any late one), and an unpaid subscription.
// The schedule runs it once a day (08:00 Cairo). Running it twice sends nothing new.

function feeLine() {
  const pay = [
    process.env.VODAFONE_CASH_NUMBER ? `فودافون كاش ${process.env.VODAFONE_CASH_NUMBER}` : '',
    process.env.INSTAPAY_HANDLE ? `إنستاباي ${process.env.INSTAPAY_HANDLE}` : '',
  ].filter(Boolean).join(' أو ');
  return pay ? `حوّل على ${pay} وارفع الصورة من تبويب الاشتراك` : 'ارفع صورة التحويل من تبويب الاشتراك';
}

function namesList(names, max = 4) {
  const head = names.slice(0, max).join('، ');
  return names.length > max ? `${head} و${names.length - max} أخرى` : head;
}

export async function runDailyDigest({ force = false } = {}) {
  const today = todayTz();
  const month = currentMonthTz();
  const day = Number(today.slice(8, 10));
  const out = { date: today, month, checked: 0, sent: 0, skipped: 0, failed: 0, digests: [] };

  const paid = await paidStudentIds();
  const paidIds = [...paid];
  const people = new Map(); // studentId -> { user, lessons, revisions, late, fee }
  const box = (id) => {
    if (!people.has(id)) people.set(id, { lessons: [], revisions: [], late: [], fee: false });
    return people.get(id);
  };

  // 1. Lessons today. Same recipients as the class list: the students picked on the
  //    session (paid only), or every paid student when the session picked nobody.
  const sessions = await Session.find({ status: 'scheduled', date: today })
    .populate('teacher', 'name')
    .populate('students', 'name');
  let allPaid = null;
  for (const s of sessions) {
    let recipients;
    if ((s.students || []).length) {
      recipients = s.students.filter((st) => st && paid.has(String(st._id))).map((st) => String(st._id));
    } else {
      if (allPaid === null) {
        allPaid = paidIds.length
          ? (await User.find({ _id: { $in: paidIds }, role: 'student', active: true, approval: { $ne: 'rejected' } }).select('name')).map((u) => String(u._id))
          : [];
      }
      recipients = allPaid;
    }
    for (const id of recipients) box(id).lessons.push({ id: String(s._id), title: s.title, time: s.time });
  }

  // 2. Revisions due today (14 days since the last revision), most overdue first.
  const memos = paidIds.length
    ? await SurahMemo.find({ status: 'memorized', student: { $in: paidIds } })
    : [];
  const dueBy = new Map();
  for (const m of memos) {
    if (!isDue(m, today)) continue;
    const k = String(m.student);
    dueBy.set(k, [...(dueBy.get(k) || []), m]);
  }
  for (const [id, due] of dueBy) {
    const items = reviewToday(due, today);
    const b = box(id);
    b.revisions = items;
    b.late = items.filter((i) => i.overdueDays >= overdueAlertDays());
  }

  // 3. Unpaid subscription, inside the existing rules: after the grace day, at most
  //    one reminder every FEE_REMIND_DAYS days and never more than FEE_MAX_REMINDERS a month.
  if (day >= feeGraceDay()) {
    const [confirmed, pendingSubs, students] = await Promise.all([
      Subscription.find({ month, status: 'confirmed' }).select('student'),
      Subscription.find({ month, status: 'pending' }).select('student'),
      User.find({ role: 'student', active: true, approval: { $nin: ['pending', 'rejected'] } }).select('name'),
    ]);
    const settled = new Set([...confirmed, ...pendingSubs].map((s) => String(s.student)));
    const unpaid = students.filter((s) => !settled.has(String(s._id)));
    const reminders = unpaid.length
      ? await PaymentReminder.find({ month, student: { $in: unpaid.map((s) => s._id) } })
      : [];
    const remindBy = new Map(reminders.map((r) => [String(r.student), r]));
    const every = feeRemindEveryDays();
    const max = feeMaxReminders();
    for (const st of unpaid) {
      const r = remindBy.get(String(st._id));
      if (r && r.count >= max) continue;
      if (r && r.lastSentAt && Date.now() - new Date(r.lastSentAt).getTime() < every * 86400000) continue;
      box(String(st._id)).fee = true;
    }
  }

  if (!people.size) return out;
  const users = await User.find({ _id: { $in: [...people.keys()] } });
  const userBy = new Map(users.map((u) => [String(u._id), u]));

  for (const [id, b] of people) {
    const user = userBy.get(id);
    if (!user || !user.active) continue;
    const parts = [];
    if (b.late.length) {
      const worst = b.late[0];
      parts.push(`مراجعة متأخرة: ${worst.name} (${worst.overdueDays} يوم)`);
      const rest = b.revisions.filter((i) => i.surah !== worst.surah).map((i) => i.name);
      if (rest.length) parts.push(`راجع كذلك: ${namesList(rest)}`);
    } else if (b.revisions.length) {
      parts.push(`مراجعة اليوم: ${namesList(b.revisions.map((i) => i.name))}`);
    }
    if (b.lessons.length) {
      const first = b.lessons[0];
      parts.push(b.lessons.length === 1 ? `حصة ${first.title} الساعة ${first.time}` : `حصص اليوم: ${b.lessons.map((l) => `${l.title} ${l.time}`).slice(0, 2).join('، ')}`);
    }
    if (b.fee) parts.push(`اشتراك ${monthAr(month)} مستحق`);
    if (!parts.length) continue;

    out.checked += 1;
    const title = b.late.length ? 'لديك مراجعة متأخرة اليوم' : 'ملخص يومك';
    const body = [parts.join(' · '), b.fee ? feeLine() : ''].filter(Boolean).join(' - ');

    // Idempotent: one row per student per day. A second run the same day sends nothing.
    if (!force) {
      const seen = await DigestLog.findOne({ user: user._id, date: today });
      if (seen) {
        out.skipped += 1;
        continue;
      }
    }
    const res = await notifyUser(user, { title, body, url: '/', tag: `digest-${today}` });
    try {
      await DigestLog.findOneAndUpdate(
        { user: user._id, date: today },
        { title, body, parts, push: res.push, ok: res.push > 0 },
        { upsert: true }
      );
    } catch (e) {
      // A parallel run already wrote the row; the student still got one notification.
      console.error('[digest] log write failed:', e.message);
    }
    // Keep the older per-item markers in step, so a manual per-item run cannot repeat them.
    if (b.revisions.length) {
      user.revisionRemindedAt = today;
      await user.save();
    }
    if (b.fee) {
      await PaymentReminder.findOneAndUpdate(
        { student: user._id, month },
        { $set: { lastSentAt: new Date(), lastBy: 'auto' }, ...(res.push > 0 ? { $inc: { count: 1 } } : {}) },
        { upsert: true }
      );
    }
    for (const l of b.lessons) {
      await ReminderLog.findOneAndUpdate(
        { session: l.id, user: user._id, channel: 'push' },
        { ok: res.push > 0, detail: `digest:${res.push}` },
        { upsert: true }
      ).catch(() => {});
    }
    if (res.push > 0) out.sent += 1;
    else if (res.pushFailed > 0) out.failed += 1;
    out.digests.push({ student: user.name, parts, push: res.push, failed: res.pushFailed });
  }
  return out;
}
