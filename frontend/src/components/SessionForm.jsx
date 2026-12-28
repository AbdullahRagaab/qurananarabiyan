import { useEffect, useState } from 'react';
import { api } from '../api';
import { DateFields, TimeFields } from './DateTimeFields';
import { fmtDate, arDigits } from '../helpers';
import { isRosteredStudent, myTeacherId } from './useAttendance';

const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// Arabic counts read wrong as «٦ حصة»: one, two, then the plural the number asks for.
const countLabel = (n) => (n === 1 ? 'حصة واحدة' : n === 2 ? 'حصتان' : `${arDigits(n)} ${n <= 10 ? 'حصص' : 'حصة'}`);

// The server refuses more than 60 classes in one go, so the form stops him here instead
// of letting him fill everything and get an error at the end.
const REPEAT_LIMIT = 60;

const dowOf = (date) => {
  const t = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(t) ? null : new Date(t).getUTCDay();
};

// The dates a repeating class will create, worked out the same way the server does, so the
// form can show him exactly what he is about to create before he saves.
function repeatDates(date, days, weeks) {
  const base = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(base) || !days.length) return [];
  const startDow = new Date(base).getUTCDay();
  const out = new Set();
  for (let w = 0; w < Math.max(1, Number(weeks) || 1); w += 1) {
    for (const d of days) {
      const offset = ((d - startDow) + 7) % 7 + 7 * w;
      out.add(new Date(base + offset * 86400000).toISOString().slice(0, 10));
    }
  }
  return [...out].sort();
}

export default function SessionForm({ isAdmin, onCreated }) {
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState({
    title: '', date: '', time: '', durationMin: 60, meetingLink: '', notes: '', teacherId: '',
  });
  const [selected, setSelected] = useState([]);
  const [repeatOn, setRepeatOn] = useState(false);
  const [days, setDays] = useState([]);
  const [weeks, setWeeks] = useState(4);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const mine = myTeacherId();
    // A teacher's list is already his own students: the server answers /api/users with the
    // students on his class rosters and the ones who picked him. Filtering it again by the
    // teacher on the account dropped the roster students and left him an empty picker.
    api('/api/users?role=student')
      .then((d) => setStudents((d.users || []).filter((u) => (mine ? isRosteredStudent(u) : u.active))))
      .catch(() => {});
    if (isAdmin) api('/api/users?role=teacher').then((d) => setTeachers((d.users || []).filter((t) => t.active))).catch(() => {});
  }, [isAdmin]);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  function toggleStudent(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const startDow = form.date ? dowOf(form.date) : null;
  const chosenDays = days.length ? days : (startDow == null ? [] : [startDow]);
  const dates = repeatOn ? repeatDates(form.date, chosenDays, weeks) : [];
  const tooMany = repeatOn && dates.length > REPEAT_LIMIT;
  // The chosen start date is not one of the repeating weekdays: the first class lands later.
  const startNotChosen = repeatOn && !!form.date && chosenDays.length > 0 && startDow != null && !chosenDays.includes(startDow);

  function toggleDay(d) {
    setDays((prev) => {
      const base = prev.length ? prev : (startDow == null ? [] : [startDow]);
      return base.includes(d) ? base.filter((x) => x !== d) : [...base, d];
    });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!form.date) return setError('اختر يوم الحصة');
    if (!form.time) return setError('اختر وقت الحصة');
    if (!selected.length) return setError('اختر طالبًا واحدًا على الأقل. الحصة لا تُنشأ بلا طلاب.');
    if (repeatOn && !chosenDays.length) return setError('اختر أيام التكرار');
    if (tooMany) return setError(`الحد الأقصى ${arDigits(REPEAT_LIMIT)} حصة في المرة، قلّل عدد الأسابيع أو الأيام`);
    setBusy(true);
    try {
      const body = { ...form, durationMin: Number(form.durationMin) || 60, studentIds: selected, teacherId: form.teacherId || undefined };
      if (repeatOn) body.repeat = { weekdays: chosenDays, weeks: Number(weeks) || 1 };
      const res = await api('/api/sessions', { method: 'POST', body });
      if (res && res.skipped && res.skipped.length) {
        setError(`تم إنشاء ${res.created} حصة، و${res.skipped.length} كانت موجودة بالفعل.`);
      }
      setForm({ title: '', date: '', time: '', durationMin: 60, meetingLink: '', notes: '', teacherId: '' });
      setSelected([]);
      // Nothing of the repeat carries over to the next class.
      setRepeatOn(false);
      setDays([]);
      setWeeks(4);
      onCreated && onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form-card" onSubmit={submit} noValidate>
      <h3>حصة جديدة</h3>
      <div className="grid2">
        <label>عنوان الحصة
          <input value={form.title} onChange={set('title')} required placeholder="مثال: حفظ سورة الملك" />
        </label>
        {isAdmin && (
          <label>المعلم
            <select value={form.teacherId} onChange={set('teacherId')}>
              <option value="">أنا (الأدمن)</option>
              {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
          </label>
        )}
        <label>التاريخ
          <DateFields value={form.date} onChange={(v) => setForm({ ...form, date: v })} required />
        </label>
        <label>الوقت
          <TimeFields value={form.time} onChange={(v) => setForm({ ...form, time: v })} required />
        </label>
        <label>المدة (دقيقة)
          <input type="number" min="15" step="15" value={form.durationMin} onChange={set('durationMin')} />
        </label>
        <label>رابط الحصة (جوجل ميت)
          <input value={form.meetingLink} onChange={set('meetingLink')} dir="ltr" placeholder="https://meet.google.com/xxx-xxxx-xxx" />
        </label>
      </div>
      <label>ملاحظات
        <input value={form.notes} onChange={set('notes')} />
      </label>
      <div>
        <span className="muted">الطلاب (اختر طالبًا واحدًا على الأقل):</span>
        {students.length ? (
          <div className="chips">
            {students.map((s) => (
              <button type="button" key={s._id} className={`chip ${selected.includes(s._id) ? 'on' : ''}`} onClick={() => toggleStudent(s._id)}>
                {s.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted">لا يوجد طلاب متاحون الآن. أضف طالبًا من صفحة المستخدمين ثم أنشئ الحصة.</p>
        )}
        {!selected.length && students.length ? (
          <p className="muted">لم تختر أحدًا بعد — الحصة لا تُنشأ حتى تختار طالبًا.</p>
        ) : null}
      </div>
      <div className={`repeat-block${repeatOn ? ' on' : ''}`}>
        <label className="repeat-toggle">
          <input type="checkbox" checked={repeatOn} onChange={(e) => { setRepeatOn(e.target.checked); setDays([]); }} />
          <span>حصص متكررة (نفس الحصة على أكثر من أسبوع)</span>
        </label>
        {repeatOn && (
          <>
            <div className="repeat-row">
              <div className="repeat-days">
                <span className="muted">أيام الحصة</span>
                <div className="chips">
                  {WEEKDAYS.map((label, d) => (
                    <button type="button" key={d} className={`chip ${chosenDays.includes(d) ? 'on' : ''}`} onClick={() => toggleDay(d)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="repeat-weeks">عدد الأسابيع
                <input type="number" min="1" max="26" value={weeks} onChange={(e) => setWeeks(e.target.value)} />
              </label>
            </div>
            {!form.time && <p className="muted repeat-summary">اختر وقت الحصة لعرض عدد الحصص.</p>}
            {form.time && dates.length > 0 && !tooMany && (
              <p className="muted repeat-summary">
                سيتم إنشاء {countLabel(dates.length)}، من {fmtDate(dates[0])} إلى {fmtDate(dates[dates.length - 1])}.
              </p>
            )}
            {tooMany && (
              <p className="warn-line repeat-warn">
                الحد الأقصى {arDigits(REPEAT_LIMIT)} حصة في المرة، وهذا الاختيار ينشئ {countLabel(dates.length)}. قلّل عدد الأسابيع أو الأيام.
              </p>
            )}
            {startNotChosen && dates.length > 0 && (
              <p className="warn-line repeat-warn">
                يوم الحصة {fmtDate(form.date)} ليس من أيام التكرار، لذا ستكون أول حصة يوم {fmtDate(dates[0])}.
              </p>
            )}
          </>
        )}
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={busy || tooMany || !selected.length}>
        {busy ? 'جارٍ الحفظ...' : (repeatOn && form.time && dates.length > 1 && !tooMany ? `إضافة ${countLabel(dates.length)}` : 'إضافة الحصة')}
      </button>
    </form>
  );
}
