import { useEffect, useState } from 'react';
import { api, fetchReceiptUrl } from '../api';
import { useAuth } from '../store';
import Tabs from '../components/Tabs';
import { askAlert } from '../components/Confirm';
import Memorization from '../components/Memorization';
import SessionList from '../components/SessionList';
import Report from '../components/Report';
import NotifyCard from '../components/NotifyCard';
import Account from '../components/Account';
import { openTab } from '../nav';
import { arDigits, compressImage, currentMonth, fmtDate, fmtMonth, methodAr, progressTypeAr, subStatusAr, todayLocal } from '../helpers';
import { DateFields, TimeFields } from '../components/DateTimeFields';

function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/sessions')
      .then((d) => {
        setSessions(d.sessions);
        setLocked(Boolean(d.locked));
      })
      .catch((e) => setError(e.message));
  }, []);
  if (error) return <div className="error">{error}</div>;
  if (locked) {
    return (
      <div className="card empty-state">
        <h3>لا توجد حصص بعد</h3>
        <p className="muted">
          تظهر الحصص وروابطها بعد تأكيد اشتراك الشهر الحالي. ارفع إثبات التحويل من تبويب الاشتراك، وبعد أن تؤكده الإدارة ستظهر الحصص هنا.
        </p>
        <div className="row-actions">
          <button type="button" className="btn primary" onClick={() => openTab('الاشتراك')}>اذهب إلى الاشتراك</button>
        </div>
      </div>
    );
  }
  if (!sessions.length) {
    return (
      <div className="card empty-state">
        <h3>لم تُجدول حصص هذا الشهر بعد</h3>
        <p className="muted">
          اشتراكك مؤكد، ولم تُضف الإدارة حصصًا لهذا الشهر حتى الآن. ستظهر الحصص وروابطها هنا فور جدولتها.
        </p>
      </div>
    );
  }
  // Pressing the button is the attendance: the server records the join with its time, and only
  // inside the class window. A refused join is silent on purpose, the student still gets in.
  function enter(session) {
    api(`/api/sessions/${session._id}/join`, { method: 'POST' }).catch(() => {});
  }

  return <SessionList sessions={sessions} onEnter={enter} />;
}

function Subscription() {
  const [config, setConfig] = useState({ planPrices: {} });
  const [subs, setSubs] = useState([]);
  const [form, setForm] = useState({
    month: currentMonth(),
    plan: 'شهري',
    amount: '',
    method: 'vodafone_cash',
    senderNumber: '',
    paidAt: '',
    reference: '',
  });
  const [shot, setShot] = useState(null); // { dataUrl, bytes, width, height }
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The teacher this student pays. Picked here, saved on his account, and carried by the
  // transfer he sends.
  const { user, refresh } = useAuth();
  const [dir, setDir] = useState({ teachers: [], fallback: {} });
  const [teacherId, setTeacherId] = useState(user?.teacher || '');
  const [teacherName, setTeacherName] = useState(user?.teacherInfo?.name || '');
  const [pickError, setPickError] = useState('');
  const [picking, setPicking] = useState(false);

  function load() {
    api('/api/subscriptions/mine').then((d) => setSubs(d.subscriptions)).catch(() => {});
  }
  useEffect(() => {
    api('/api/config').then(setConfig).catch(() => {});
    api('/api/users/teachers/directory').then(setDir).catch(() => {});
    load();
  }, []);

  // A transfer under review pins the teacher for this month: it cannot be re-pointed while
  // someone is looking at it.
  const waiting = subs.some((s) => s.status === 'pending');
  const chosen = (dir.teachers || []).find((t) => String(t._id) === String(teacherId)) || null;
  const wallet = chosen && chosen.payWallet ? chosen.payWallet : dir.fallback?.vodafoneCashNumber || '';
  const instapay = chosen && chosen.payInstapay ? chosen.payInstapay : dir.fallback?.instapayHandle || '';

  async function pickTeacher(t) {
    if (waiting || picking) return;
    setPickError('');
    setPicking(true);
    try {
      const d = await api('/api/users/me/teacher', { method: 'PATCH', body: { teacherId: t._id } });
      setTeacherId(d.teacher._id);
      setTeacherName(d.teacher.name);
      if (refresh) refresh();
    } catch (err) {
      setPickError(err.message);
    } finally {
      setPicking(false);
    }
  }

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function onFile(e) {
    const f = e.target.files[0];
    setError('');
    setShot(null);
    if (!f) return;
    if (!f.type.startsWith('image/')) return setError('اختر صورة لقطة الشاشة');
    try {
      const out = await compressImage(f);
      setShot(out);
    } catch (err) {
      setError(err.message);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(form.month)) return setError('اختر شهر الاشتراك');
    const amountNum = Number(form.amount);
    if (!form.amount || !Number.isFinite(amountNum) || amountNum <= 0) return setError('اكتب المبلغ المحوَّل بالأرقام، أكبر من صفر');
    const senderDigits = String(form.senderNumber || '').replace(/\D/g, '');
    if (form.senderNumber && (senderDigits.length < 8 || senderDigits.length > 15)) {
      return setError('رقم المحفظة الذي حوّلت منه غير صحيح. اكتبه بالأرقام، مثل ٠١٠١٢٣٤٥٦٧٨');
    }
    if (!shot) return setError('ارفع لقطة شاشة التحويل');
    if (!teacherId) return setError('اختر معلمك أولًا، ثم أرسل التحويل');
    setError('');
    setMsg('');
    setBusy(true);
    try {
      const d = await api('/api/subscriptions', {
        method: 'POST',
        body: {
          ...form,
          amount: Number(form.amount),
          screenshot: shot.dataUrl,
        },
      });
      setMsg(
        d.resubmitted
          ? 'تم إرسال الشهر مرة أخرى للمراجعة بعد الرفض. ستؤكد الإدارة الاشتراك وستصلك رسالة.'
          : 'تم الإرسال للمراجعة. ستؤكد الإدارة الاشتراك وستصلك رسالة.'
      );
      setShot(null);
      setForm({ ...form, amount: '', senderNumber: '', paidAt: '', reference: '' });
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const planNames = Object.keys(config.planPrices || {});
  const expected = config.planPrices?.[form.plan];

  const thisMonth = currentMonth();
  const mine = subs.find((s) => s.month === thisMonth);
  const mineLabel = !mine
    ? 'لم يُدفع بعد'
    : mine.status === 'confirmed'
      ? 'مدفوع ومؤكد'
      : mine.status === 'partial'
        ? 'مدفوع جزئيًا'
        : mine.status === 'pending'
          ? 'التحويل تحت المراجعة'
          : 'التحويل مرفوض، أرسله مرة أخرى';

  return (
    <div>
      <div className="card" data-testid="my-subscription-status">
        <h3>اشتراك {fmtMonth(thisMonth)}</h3>
        <span className={`badge ${mine ? mine.status : 'pending'}`}>{mineLabel}</span>
        {mine?.status === 'rejected' && mine.adminNote && <p className="muted">ملاحظة الإدارة: {mine.adminNote}</p>}
        {mine?.status === 'confirmed' && mine.amount ? <p className="muted">تم تأكيد {mine.amount} جنيه.</p> : null}
        {mine && mine.remaining > 0 && (
          <p className="pay-remaining">
            <b>باقي عليك {arDigits(mine.remaining)} جنيه</b>
            {mine.paidTotal ? ` — دفعت ${arDigits(mine.paidTotal)} من ${arDigits(mine.expectedAmount)}.` : null}
          </p>
        )}
        {mine?.status === 'partial' && (
          <p className="muted">اشتراك الشهر لم يُفعّل بعد. أرسل الباقي من النموذج بالأسفل ويُضاف إلى نفس الشهر.</p>
        )}
      </div>
      <div className="card" data-testid="my-teacher">
        <h3>معلمك</h3>
        <p className="muted" style={{ marginTop: -4 }}>
          {waiting
            ? 'تحويلك قيد المراجعة، ولا يمكن تغيير المعلم قبل أن يُراجع.'
            : 'اختر المعلم الذي ستحوّل إليه اشتراكك. التحويل يذهب إليه ويظهر في اشتراكاته.'}
        </p>
        {dir.teachers?.length ? (
          <div className="teacher-pick">
            {dir.teachers.map((t) => {
              const on = String(t._id) === String(teacherId);
              return (
                <button
                  key={t._id}
                  type="button"
                  className={`teacher-row${on ? ' on' : ''}`}
                  disabled={waiting || picking}
                  onClick={() => pickTeacher(t)}
                  aria-pressed={on}
                >
                  <span className="teacher-radio" aria-hidden="true" />
                  {t.photoUrl
                    ? <img className="avatar avatar-img sm" src={t.photoUrl} alt="" />
                    : <span className="avatar sm">{(t.name || '?').trim().charAt(0)}</span>}
                  <span className="teacher-who">
                    <b>{t.name}</b>
                    {t.bio ? <span className="muted">{t.bio}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="muted">لا يوجد معلمون متاحون الآن. تواصل مع الإدارة.</p>
        )}
        {pickError && <div className="error">{pickError}</div>}
        {teacherName && (wallet || instapay) && (
          <div className="teacher-wallet">
            <div className="tw-head">حوّل إلى {teacherName}</div>
            {wallet && <p>فودافون كاش: <b dir="ltr">{wallet}</b></p>}
            {instapay && <p>إنستاباي: <b dir="ltr">{instapay}</b></p>}
            <p className="muted">
              {chosen && chosen.payWallet && chosen.payInstapay
                ? 'هذه أرقام معلمك نفسه، وتُحفظ مع التحويل ليراجعه هو.'
                : chosen && (chosen.payWallet || chosen.payInstapay)
                  ? 'أرقام معلمك تظهر هنا، وما لم يسجّله منها يظهر بأرقام الأكاديمية.'
                  : 'هذه أرقام الأكاديمية، لأن معلمك لم يسجّل أرقامه بعد.'}
            </p>
          </div>
        )}
      </div>

      <div className="card pay-info">
        <h3>طرق الدفع</h3>
        {config.vodafoneCashNumber && <p>فودافون كاش: <b dir="ltr">{config.vodafoneCashNumber}</b></p>}
        {config.instapayHandle && <p>إنستاباي: <b dir="ltr">{config.instapayHandle}</b></p>}
        <p className="muted">حوّل المبلغ وارفع لقطة شاشة التحويل هنا، وستؤكد الإدارة اشتراكك.</p>
      </div>

      <form className="card form-card" onSubmit={submit} noValidate>
        <h3>اشتراك جديد</h3>
        <div className="grid2">
          <label>شهر الاشتراك
            <input type="month" value={form.month} onChange={set('month')} required />
          </label>
          <label>الباقة
            {planNames.length ? (
              <select value={form.plan} onChange={set('plan')}>
                {planNames.map((p) => <option key={p} value={p}>{p}</option>)}
                {!planNames.includes(form.plan) && <option value={form.plan}>{form.plan}</option>}
              </select>
            ) : (
              <input value={form.plan} onChange={set('plan')} />
            )}
          </label>
          <label>المبلغ (جنيه)
            <input type="number" min="1" value={form.amount} onChange={set('amount')} required />
          </label>
          <label>طريقة الدفع
            <select value={form.method} onChange={set('method')}>
              <option value="vodafone_cash">فودافون كاش</option>
              <option value="instapay">إنستاباي</option>
            </select>
          </label>
          <label>الرقم الذي حوّلت منه
            <input value={form.senderNumber} onChange={set('senderNumber')} dir="ltr" placeholder="01xxxxxxxxx" />
          </label>
          <label>تاريخ التحويل
            <DateFields
              value={(form.paidAt || '').slice(0, 10)}
              onChange={(v) => setForm({ ...form, paidAt: v ? `${v}T${(form.paidAt || '').slice(11, 16) || '12:00'}` : '' })}
            />
          </label>
          <label>وقت التحويل
            <TimeFields
              value={(form.paidAt || '').slice(11, 16)}
              onChange={(v) => setForm({ ...form, paidAt: `${(form.paidAt || '').slice(0, 10) || todayLocal()}T${v || '12:00'}` })}
            />
          </label>
          <label>رقم العملية (اختياري)
            <input value={form.reference} onChange={set('reference')} dir="ltr" />
          </label>
        </div>
        {expected ? <p className="muted">سعر الباقة "{form.plan}": {expected} جنيه</p> : null}
        <label>لقطة شاشة التحويل
          <input type="file" accept="image/*" onChange={onFile} required={!shot} />
        </label>
        {shot && (
          <div className="shot-preview">
            <img className="preview" src={shot.dataUrl} alt="معاينة لقطة الشاشة" />
            <span className="muted">
              تم تصغير الصورة إلى {shot.width}×{shot.height} ({Math.round(shot.bytes / 1024)} كيلوبايت) قبل الرفع.
            </span>
          </div>
        )}
        {error && <div className="error">{error}</div>}
        {msg && <div className="success">{msg}</div>}
        <button className="btn primary" disabled={busy || !teacherId}>
          {busy ? 'جارٍ الإرسال...' : teacherName ? `إرسال إلى ${teacherName}` : 'اختر معلمك أولاً'}
        </button>
      </form>

      <h3>اشتراكاتي</h3>
      {subs.length === 0 ? <p className="muted">لا توجد اشتراكات بعد.</p> : (
        <div className="list">
          {subs.map((s) => (
            <div className="card row-card" key={s._id}>
              <div className="row-main">
                <strong>شهر {fmtMonth(s.month)} - {s.plan}</strong>
                <span className="muted">{s.amount} جنيه - {methodAr[s.method]}</span>
                {s.adminNote && <span className="muted">ملاحظة الإدارة: {s.adminNote}</span>}
              </div>
              <div className="row-side">
                <span className={`badge ${s.status}`}>{subStatusAr[s.status]}</span>
                {s.hasReceipt && (
                  <button
                    className="btn small"
                    onClick={async () => {
                      try {
                        const url = await fetchReceiptUrl(s._id);
                        window.open(url, '_blank');
                      } catch (e) {
                        askAlert(e.message);
                      }
                    }}
                  >الصورة</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Progress() {
  const [entries, setEntries] = useState([]);
  const [sum, setSum] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/progress').then((d) => setEntries(d.progress)).catch((e) => setError(e.message));
    api('/api/progress/summary').then((d) => setSum(d.summary)).catch(() => {});
  }, []);
  if (error) return <div className="error">{error}</div>;
  return (
    <div>
      {sum && (
        <div className="card" data-testid="progress-summary">
          <h3>تقدمي</h3>
          <div className="stats">
            <div className="stat"><b>{sum.totalPages}</b><span>صفحة محفوظة</span></div>
            <div className="stat"><b>{sum.monthPages}</b><span>صفحات هذا الشهر</span></div>
            <div className="stat"><b>{sum.memorized}</b><span>سورة محفوظة</span></div>
            <div className="stat"><b style={sum.due ? { color: '#b45309' } : undefined}>{sum.due || 0}</b><span>محتاجة مراجعة</span></div>
            <div className="stat"><b>{sum.reports}</b><span>تقرير حصة</span></div>
          </div>
          {sum.last && (
            <p className="muted">
              آخر تقرير ({fmtDate(sum.last.date)}): {progressTypeAr[sum.last.type]}
              {sum.last.surah ? ` - سورة ${sum.last.surah}` : ''}{sum.last.pages != null ? ` - ${sum.last.pages} صفحة` : ''}
              {sum.last.notes ? ` - ${sum.last.notes}` : ''}
            </p>
          )}
        </div>
      )}
      <Memorization canEdit={false} />
      <h3>تقارير الحصص</h3>
      {!entries.length && <p className="muted">لا توجد متابعة مسجلة بعد.</p>}
      <div className="list">
        {entries.map((p) => (
          <div className="card row-card" key={p._id}>
            <div className="row-main">
              <strong>{progressTypeAr[p.type]}{p.surah ? ` - سورة ${p.surah}` : ''}{p.pages != null ? ` - ${p.pages} صفحة` : ''}</strong>
              <span className="muted">{fmtDate(p.date)} - المعلم: {p.teacher?.name || '-'}</span>
              {p.fromAyah != null && <span className="muted">من آية {p.fromAyah} إلى {p.toAyah ?? ''}</span>}
              {p.notes && <span className="muted">{p.notes}</span>}
            </div>
            {p.grade != null && <div className="row-side"><span className="badge grade">{p.grade}/10</span></div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// The student's own teacher: photo, name and bio, at the top of his page.
function MyTeacher() {
  const { user } = useAuth();
  const t = user?.teacherInfo;
  if (!t) return null;
  return (
    <div className="card teacher-card my-teacher" data-testid="my-teacher">
      {t.photoUrl
        ? <img className="avatar avatar-img lg" src={t.photoUrl} alt="" />
        : <div className="avatar lg">{(t.name || '?').charAt(0)}</div>}
      <div className="teacher-card-body">
        <strong>{t.name}</strong>
        <span className="muted small">معلمك</span>
        {t.bio && <p className="teacher-bio">{t.bio}</p>}
      </div>
    </div>
  );
}

export default function Student() {
  const { user } = useAuth();
  return (
    <>
      <MyTeacher />
      <Tabs tabs={[
      { label: 'حصصي', content: <Sessions /> },
      { label: 'الاشتراك', content: <Subscription /> },
      { label: 'تقدمي', content: <Progress /> },
      { label: 'تقريري الشهري', content: <Report fixedStudentId={user.id || user._id} /> },
      { label: 'الإشعارات', content: <NotifyCard /> },
      { label: 'حسابي', content: <Account /> },
      ]} />
    </>
  );
}
