import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import PaymentReminder from '../models/PaymentReminder.js';
import { notifyUser } from './notify.js';
import { currentMonthTz } from './access.js';
import { getPlanPrices } from './settings.js';
import { monthAr } from '../helpers/labels.js';

const TZ = process.env.APP_TIMEZONE || 'Africa/Cairo';

export function todayTz() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// Automatic fee reminders start after this day of the month, repeat at most every
// FEE_REMIND_DAYS days, and stop after FEE_MAX_REMINDERS reminders.
export function feeGraceDay() {
  return Number(process.env.FEE_GRACE_DAY || 3);
}
export function feeRemindEveryDays() {
  return Number(process.env.FEE_REMIND_DAYS || 4);
}
export function feeMaxReminders() {
  return Number(process.env.FEE_MAX_REMINDERS || 4);
}

// Students the academy expects a payment from this month.
function studentFilter() {
  return { role: 'student', active: true, approval: { $nin: ['pending', 'rejected'] } };
}

// Who paid this month, whose transfer is waiting for review, and who has not paid.
export async function monthFees(month) {
  const [students, subs, reminders, prices] = await Promise.all([
    User.find(studentFilter()).select('name phone email').sort({ name: 1 }),
    Subscription.find({ month }).select('student status amount plan method'),
    PaymentReminder.find({ month }),
    getPlanPrices(),
  ]);
  const subBy = new Map(subs.map((s) => [String(s.student), s]));
  const remindBy = new Map(reminders.map((r) => [String(r.student), r]));
  const paid = [];
  const pending = [];
  const unpaid = [];
  for (const st of students) {
    const sub = subBy.get(String(st._id));
    const who = { _id: st._id, name: st.name, phone: st.phone || '' };
    if (sub && sub.status === 'confirmed') {
      paid.push({ ...who, amount: sub.amount, plan: sub.plan, method: sub.method });
    } else if (sub && sub.status === 'pending') {
      pending.push({ ...who, amount: sub.amount, plan: sub.plan, method: sub.method });
    } else {
      const r = remindBy.get(String(st._id));
      unpaid.push({
        ...who,
        rejected: sub?.status === 'rejected',
        reminders: r?.count || 0,
        lastRemindedAt: r?.lastSentAt || null,
        lastAttemptAt: r?.lastAttemptAt || r?.lastSentAt || null,
        lastDeliveredAt: r?.lastDeliveredAt || null,
      });
    }
  }
  const monthly = Number(prices?.monthly) || null;
  return {
    month,
    students: students.length,
    paid,
    pending,
    unpaid,
    totals: {
      paid: paid.length,
      pending: pending.length,
      unpaid: unpaid.length,
      revenue: paid.reduce((a, s) => a + (Number(s.amount) || 0), 0),
      expected: monthly ? monthly * students.length : null,
    },
    planPrices: prices,
    graceDay: feeGraceDay(),
  };
}

function feeBody(month) {
  const pay = [
    process.env.VODAFONE_CASH_NUMBER ? `فودافون كاش ${process.env.VODAFONE_CASH_NUMBER}` : '',
    process.env.INSTAPAY_HANDLE ? `إنستاباي ${process.env.INSTAPAY_HANDLE}` : '',
  ].filter(Boolean).join(' أو ');
  return `اشتراك شهر ${monthAr(month)} ما زال مستحقًا. ${pay ? `حوّل على ${pay} ` : 'حوّل '}وارفع صورة التحويل من تبويب الاشتراك.`;
}

// One reminder to one student. The month's counter moves only when a push really went out.
export async function remindFee(user, month, { by = 'admin' } = {}) {
  const res = await notifyUser(user, {
    title: 'تذكير باشتراك الشهر',
    body: feeBody(month),
    url: '/',
    tag: `fee-${month}`,
  });
  // Two separate facts: that we tried, and that a device received it. Older rows only have
  // lastSentAt, which was written even when nothing was delivered, so the screen treats a
  // legacy stamp without a delivery stamp as unverified rather than delivered.
  const now = new Date();
  const update = {
    $set: res.push > 0
      ? { lastSentAt: now, lastAttemptAt: now, lastDeliveredAt: now, lastBy: by }
      : { lastAttemptAt: now, lastBy: by },
  };
  if (res.push > 0) update.$inc = { count: 1 };
  await PaymentReminder.findOneAndUpdate({ student: user._id, month }, update, { upsert: true });
  return res;
}

// Automatic pass over everyone who has not paid this month.
export async function runFeesTick({ force = false } = {}) {
  const month = currentMonthTz();
  const day = Number(todayTz().slice(8, 10));
  const out = { feeMonth: month, feeDay: day, feeChecked: 0, feeSent: 0, feeSkipped: 0 };
  if (!force && day < feeGraceDay()) {
    out.feeSkipped = 'before-grace-day';
    return out;
  }
  const [confirmed, pendingSubs, students] = await Promise.all([
    Subscription.find({ month, status: 'confirmed' }).select('student'),
    Subscription.find({ month, status: 'pending' }).select('student'),
    User.find(studentFilter()).select('name email phone'),
  ]);
  const settled = new Set([...confirmed, ...pendingSubs].map((s) => String(s.student)));
  const unpaid = students.filter((s) => !settled.has(String(s._id)));
  out.feeChecked = unpaid.length;
  if (!unpaid.length) return out;

  const reminders = await PaymentReminder.find({ month, student: { $in: unpaid.map((s) => s._id) } });
  const remindBy = new Map(reminders.map((r) => [String(r.student), r]));
  const every = feeRemindEveryDays();
  const max = feeMaxReminders();
  for (const student of unpaid) {
    const r = remindBy.get(String(student._id));
    if (!force) {
      if (r && r.count >= max) {
        out.feeSkipped += 1;
        continue;
      }
      if (r && r.lastSentAt && Date.now() - new Date(r.lastSentAt).getTime() < every * 86400000) {
        out.feeSkipped += 1;
        continue;
      }
    }
    const res = await remindFee(student, month, { by: 'auto' });
    if (res.push > 0) out.feeSent += 1;
  }
  return out;
}
