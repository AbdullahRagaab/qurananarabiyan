import { Router } from 'express';
import User from '../models/User.js';
import Session from '../models/Session.js';
import Subscription from '../models/Subscription.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { currentMonthTz } from '../services/access.js';
import { effectiveStatus } from '../services/attendance.js';
import { getPlanPrices, expectedForPlan } from '../services/settings.js';

const router = Router();
const TZ = process.env.APP_TIMEZONE || 'Africa/Cairo';

function ymd(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

// One-screen overview for the admin: people, requests, money, classes.
router.get('/', authRequired, requireRole('admin'), async (req, res) => {
  try {
    const month = currentMonthTz();
    const today = ymd(new Date());
    const in7 = ymd(new Date(Date.now() + 7 * 86400000));
    const [students, teachers, pendingUsers, subsMonth, pendingSubs, upcoming, todayList, laterScheduled] = await Promise.all([
      // A deactivated account is history, not a person on the books: every home figure counts active accounts only.
      User.find({ role: 'student', active: true, $or: [{ approval: 'approved' }, { approval: { $exists: false } }] }).select('name email phone teacher active'),
      User.countDocuments({ role: 'teacher', active: true }),
      User.find({ role: 'student', approval: 'pending' }).sort({ createdAt: -1 }).limit(5).select('name phone age quranLevel createdAt'),
      Subscription.find({ month }).select('student status amount'),
      Subscription.find({ status: 'pending' }).sort({ createdAt: -1 }).limit(5).populate('student', 'name').select('student month amount method createdAt'),
      Session.find({ status: 'scheduled', date: { $gte: today, $lte: in7 } }).sort({ date: 1, time: 1 }).limit(8).populate('teacher', 'name').select('title date time teacher students meetingLink'),
      // حصص اليوم: every figure the home card shows is scoped to today's date, so the count,
      // the breakdown and the rows cannot drift apart. A class that has ended counts as done
      // even if nobody pressed «تمت».
      Session.find({ date: today }).sort({ time: 1 }).populate('teacher', 'name').select('title date time durationMin teacher students status meetingLink'),
      // «حصص في الأيام القادمة»: what is still scheduled after today.
      Session.countDocuments({ status: 'scheduled', date: { $gt: today } }),
    ]);
    const todayRows = todayList.map((s) => ({ session: s, status: effectiveStatus(s) }));
    const todayScheduled = todayRows.filter((r) => r.status === 'scheduled').length;
    const todayDone = todayRows.filter((r) => r.status === 'done').length;
    const todayCancelled = todayRows.filter((r) => r.status === 'cancelled').length;
    const upcomingCount = laterScheduled + todayScheduled;
    const pendingUsersTotal = await User.countDocuments({ role: 'student', approval: 'pending' });
    const pendingSubsTotal = await Subscription.countDocuments({ status: 'pending' });
    const paidIds = new Set(subsMonth.filter((s) => s.status === 'confirmed').map((s) => String(s.student)));
    const activeStudents = students.filter((s) => s.active);
    const unpaid = activeStudents.filter((s) => !paidIds.has(String(s._id)));
    const revenue = subsMonth.filter((s) => s.status === 'confirmed').reduce((a, s) => a + (s.amount || 0), 0);
    // What a late student owes this month: the monthly plan price. The home shows it next to
    // each unpaid name instead of leaving the admin to guess.
    const prices = await getPlanPrices();
    const monthlyPrice = expectedForPlan(prices, 'شهري') || Number(prices?.monthly) || null;
    res.json({
      month,
      today,
      people: { students: students.length, activeStudents: activeStudents.length, teachers, unassignedStudents: activeStudents.filter((s) => !s.teacher).length },
      requests: { pending: pendingUsersTotal, latest: pendingUsers },
      money: { revenueThisMonth: revenue, monthlyPrice, paidStudents: paidIds.size, unpaidStudents: unpaid.length, unpaidList: unpaid.slice(0, 8).map((s) => ({ _id: s._id, name: s.name, phone: s.phone })), pendingPayments: pendingSubsTotal, latestPending: pendingSubs },
      classes: {
        today: todayDone + todayCancelled + todayScheduled,
        done: todayDone,
        cancelled: todayCancelled,
        scheduled: todayScheduled,
        todayList: todayRows.map(({ session: s, status }) => ({
          _id: s._id,
          title: s.title,
          date: s.date,
          time: s.time,
          status,
          teacher: s.teacher?.name || '',
          students: (s.students || []).length,
          hasMeet: !!s.meetingLink,
        })),
        upcomingCount,
        upcoming: upcoming.filter((s) => effectiveStatus(s) !== 'done').map((s) => ({ _id: s._id, title: s.title, date: s.date, time: s.time, teacher: s.teacher?.name || '', students: (s.students || []).length, hasMeet: !!s.meetingLink })),
      },
    });
  } catch (e) {
    console.error('[dashboard]', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

export default router;
