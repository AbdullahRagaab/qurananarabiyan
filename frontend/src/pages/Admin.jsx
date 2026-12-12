import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import Tabs from '../components/Tabs';
import { sameTab } from '../nav';
import PasswordResets from '../components/PasswordResets';
import { askConfirm } from '../components/Confirm';
import { toast } from '../components/Toast';
import SessionList from '../components/SessionList';
import SessionForm from '../components/SessionForm';
import SessionEdit from '../components/SessionEdit';
import Reminders from '../components/Reminders';
import Report from '../components/Report';
import ParentReports from '../components/ParentReports';
import PaymentReview from '../components/PaymentReview';
import { monthOptions, useFeesOverview } from '../components/FeesOverview';
import NotifyCard from '../components/NotifyCard';
import PhotoCrop from '../components/PhotoCrop';
import Account from '../components/Account';
import { TeachersList } from './Teachers';
import { arDigits, currentMonth, fmtDate, fmtDateTime, fmtMonth, fmtTime, methodAr, subStatusAr } from '../helpers';
import { Skeleton } from '../components/Loading';

function PlanPrices({ prices, onSaved }) {
  const [rows, setRows] = useState(() => Object.entries(prices || {}).map(([plan, price]) => ({ plan, price: String(price) })));
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  function setRow(i, k, v) {
    const next = rows.slice();
    next[i] = { ...next[i], [k]: v };
    setRows(next);
  }

  async function save() {
    setError('');
    setMsg('');
    const planPrices = {};
    for (const r of rows) if (r.plan && r.price) planPrices[r.plan.trim()] = Number(r.price);
    try {
      const d = await api('/api/settings/plans', { method: 'PUT', body: { planPrices } });
      setMsg('تم حفظ الأسعار.');
      toast('تم حفظ الأسعار.');
      onSaved && onSaved(d.planPrices);
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  return (
    <div className="card">
      <h3>أسعار الباقات</h3>
      <p className="muted">تُقارَن بها مبالغ التحويل، وإذا لم يتطابق المبلغ يظهر تنبيه في نافذة المراجعة.</p>
      {rows.map((r, i) => (
        <div className="price-row" key={i}>
          <input placeholder="اسم الباقة" value={r.plan} onChange={(e) => setRow(i, 'plan', e.target.value)} />
          <input placeholder="السعر بالجنيه" type="number" min="1" value={r.price} onChange={(e) => setRow(i, 'price', e.target.value)} />
        </div>
      ))}
      <div className="btn-row">
        <button type="button" className="btn small" onClick={() => setRows([...rows, { plan: '', price: '' }])}>+ باقة</button>
        <button type="button" className="btn small primary" onClick={save}>حفظ الأسعار</button>
      </div>
      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
    </div>
  );
}

const PAY_FILTERS = [
  ['pending', 'قيد المراجعة'],
  ['confirmed', 'مؤكد'],
  ['rejected', 'مرفوض'],
  ['void', 'مؤرشف'],
  ['', 'الكل'],
];

const USER_ROLE_FILTERS = [['', 'الكل'], ['student', 'الطلاب'], ['teacher', 'المعلمون'], ['admin', 'الإدارة']];
const USER_STATUS_FILTERS = [['', 'كل الحالات'], ['active', 'نشط'], ['suspended', 'موقوف'], ['pending', 'بانتظار الموافقة']];
const USER_STATUS_LABEL = Object.fromEntries(USER_STATUS_FILTERS);

const initialOf = (name) => (name || '').trim().charAt(0) || '؟';
const money = (n) => Number(n || 0).toLocaleString('ar-EG');

// The reminder history on one line, whatever the record holds.
function reminderLine(u) {
  if (u.lastDeliveredAt) {
    return `آخر تذكير وصل ${fmtDateTime(u.lastDeliveredAt)}${u.reminders > 1 ? ` · وصل ${arDigits(u.reminders)} مرة` : ''}`;
  }
  if (u.reminders) {
    return `وصل ${arDigits(u.reminders)} تذكير سابقًا · آخر إرسال ${u.lastRemindedAt ? fmtDateTime(u.lastRemindedAt) : 'غير معروف'} · الوصول غير مؤكد`;
  }
  if (u.lastAttemptAt) return `آخر محاولة ${fmtDateTime(u.lastAttemptAt)} · لم يتأكد الوصول`;
  return 'لم يُذكَّر بعد';
}

// المدفوعات: the month's money picture at the top, then the ledger, then who still owes.
// The month strip drives both halves; «كل الشهور» widens the ledger only, so the summary keeps
// a real month and says which one it is.
function Payments() {
  const [filter, setFilter] = useState('pending');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [month, setMonth] = useState(currentMonth());
  const [allMonths, setAllMonths] = useState(false);
  const [q, setQ] = useState('');
  const [subs, setSubs] = useState([]);
  const [prices, setPrices] = useState({});
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [review, setReview] = useState(null);
  const [showPrices, setShowPrices] = useState(false);
  const months = monthOptions();

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (filter) p.set('status', filter);
    if (!allMonths) p.set('month', month);
    if (q.trim()) p.set('q', q.trim());
    const qs = p.toString();
    api(`/api/subscriptions${qs ? `?${qs}` : ''}`)
      .then((d) => {
        setSubs(d.subscriptions);
        setPrices(d.planPrices || {});
      })
      .catch((e) => setError(e.message));
  }, [filter, month, allMonths, q]);
  useEffect(load, [load]);

  const fees = useFeesOverview(month, load);

  // The funnel closes on a click outside it or on Escape, the same way it does on الرئيسية.
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onDown = (e) => {
      if (!e.target.closest || !e.target.closest('.dash-filter-wrap')) setFiltersOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setFiltersOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

  // المدفوعات takes the same wide column as الرئيسية: the month report needs two columns.
  useEffect(() => {
    document.body.classList.add('qa-wide-pay');
    return () => document.body.classList.remove('qa-wide-pay');
  }, []);

  function pickMonth(m) {
    setMonth(m);
    setAllMonths(false);
    setMsg('');
    setError('');
    fees.setMsg('');
    fees.setError('');
  }

  // Nothing is destroyed: the row and its receipt stay in the record as مؤرشف.
  async function onArchive(sub) {
    const who = sub.student?.name || sub.studentName || 'طالب محذوف';
    if (!(await askConfirm({ message: `أرشفة دفعة ${who} لشهر ${fmtMonth(sub.month)}؟ تفضل في السجل مع صورة الإيصال، وتختفي من القوائم النشطة.`, danger: true }))) return;
    setError('');
    setMsg('');
    try {
      await api(`/api/subscriptions/${sub._id}`, { method: 'DELETE' });
      setMsg('تم أرشفة الدفعة.');
      toast('تم أرشفة الدفعة.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  async function onReview(sub, status, adminNote) {
    setError('');
    setMsg('');
    try {
      await api(`/api/subscriptions/${sub._id}`, { method: 'PATCH', body: { status, adminNote } });
      setMsg(status === 'confirmed' ? 'تم تأكيد الاشتراك، والطالب وصله إشعار.' : 'تم رفض الاشتراك، والطالب وصله إشعار.');
      toast(status === 'confirmed' ? 'تم تأكيد الاشتراك.' : 'تم رفض الاشتراك.');
      setReview(null);
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  const d = fees.data;
  const totals = d?.totals;
  const unpaid = d?.unpaid || [];
  const pending = d?.pending || [];
  const paid = d?.paid || [];
  const pendingSum = pending.reduce((a, u) => a + (Number(u.amount) || 0), 0);
  const lastAttempt = unpaid.reduce((acc, u) => (u.lastAttemptAt && u.lastAttemptAt > acc ? u.lastAttemptAt : acc), '');
  const people = totals ? totals.paid + totals.pending + totals.unpaid : 0;
  const share = (n) => (people ? `${Math.round((n / people) * 100)}%` : '0%');
  const activeLabel = (PAY_FILTERS.find(([v]) => v === filter) || [])[1] || '';
  const ledgerRef = useRef(null);

  // «تحت المراجعة» in the side column is the same list the ledger shows: take the reader there.
  function openPendingLedger() {
    setFilter('pending');
    const el = ledgerRef.current;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="pay-page">
      <div className="pay-head">
        <div className="pay-head-l">
          <h1 className="dash-h1">اشتراكات الشهر</h1>
          <div className="pay-sub">مراجعة الدفعات ومتابعة من لم يدفع</div>
        </div>
        <div className="pay-seg" role="group" aria-label="الشهر">
          <button
            type="button"
            className={allMonths ? 'on' : ''}
            aria-pressed={allMonths}
            onClick={() => { setAllMonths(true); setMsg(''); setError(''); }}
          >
            كل الشهور
          </button>
          {months.map((m) => (
            <button
              key={m}
              type="button"
              className={!allMonths && month === m ? 'on' : ''}
              aria-pressed={!allMonths && month === m}
              onClick={() => pickMonth(m)}
            >
              {fmtMonth(m)}
            </button>
          ))}
        </div>
      </div>

      <div className="dash-toolbar pay-tools">
        <div className="dash-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.6-3.6" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث بالاسم أو الهاتف"
            aria-label="بحث في الدفعات بالاسم أو الهاتف"
          />
          {filter !== '' && (
            <button type="button" className="dash-filter-chip" onClick={() => setFilter('')} title="إلغاء التصفية">
              {activeLabel}
              <span aria-hidden="true">×</span>
            </button>
          )}
          <div className="dash-filter-wrap">
            <button
              type="button"
              className="dash-filter-btn"
              aria-expanded={filtersOpen}
              aria-haspopup="menu"
              aria-label="تصفية الدفعات"
              title="تصفية"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 5h18l-7 8v6l-4 2v-8z" />
              </svg>
            </button>
            {filtersOpen && (
              <div className="dash-filter-menu" role="menu">
                {PAY_FILTERS.map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    role="menuitemradio"
                    aria-checked={filter === v}
                    className={`dash-filter-item ${filter === v ? 'on' : ''}`}
                    onClick={() => { setFilter(v); setFiltersOpen(false); }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          className={`pay-prices ${showPrices ? 'on' : ''}`}
          aria-expanded={showPrices}
          onClick={() => setShowPrices((v) => !v)}
        >
          {showPrices ? 'إخفاء الأسعار' : 'أسعار الباقات'}
        </button>
      </div>

      {showPrices && <PlanPrices prices={prices} onSaved={(p) => { setPrices(p); load(); }} />}
      {error && <div className="error">{error}</div>}
      {msg && <div className="success">{msg}</div>}
      {fees.error && <div className="error">{fees.error}</div>}
      {fees.msg && <div className="success">{fees.msg}</div>}

      <div className="pay-grid">
        <div className="dash-tiles pay-tiles">
          <article className="dash-tile primary">
            <div className="dash-tile-top">
              <div>
                <div className="dash-tile-label">دفعوا</div>
                <div className="dash-tile-sub">{totals ? `${money(totals.revenue)} جنيه محصّلة` : '…'}</div>
              </div>
              <div className="dash-tile-num">{totals ? arDigits(totals.paid) : '—'}</div>
            </div>
          </article>
          <article className="dash-tile">
            <div className="dash-tile-top">
              <div>
                <div className="dash-tile-label">تحت المراجعة</div>
                <div className="dash-tile-sub">
                  {pendingSum ? `${money(pendingSum)} جنيه بانتظار التأكيد` : 'لا شيء بانتظار التأكيد'}
                </div>
              </div>
              <div className="dash-tile-num">{totals ? arDigits(totals.pending) : '—'}</div>
            </div>
          </article>
          <article className="dash-tile">
            <div className="dash-tile-top">
              <div>
                <div className="dash-tile-label">لم يدفعوا</div>
                <div className="dash-tile-sub">
                  {lastAttempt ? `آخر محاولة ${fmtDateTime(lastAttempt)}` : 'لم يُذكَّر أحد بعد'}
                </div>
              </div>
              <div className="dash-tile-num">{totals ? arDigits(totals.unpaid) : '—'}</div>
            </div>
          </article>
        </div>

        <div className="dash-card pay-money">
          <div className="dash-card-head">المحصّل <span className="dash-pill">{fmtMonth(month)}</span></div>
          <div className="dash-money-big">
            <b>{totals ? money(totals.revenue) : '—'}</b><span>جنيه</span>
          </div>
          <div className="dash-bar pay-bar">
            <i style={{ width: share(totals?.paid || 0) }} />
            <i className="pend" style={{ width: share(totals?.pending || 0) }} />
          </div>
          <div className="dash-donut-legend">
            <span><i className="dash-key paid" />دفعوا <b>{totals ? arDigits(totals.paid) : '—'}</b></span>
            <span><i className="dash-key pend" />تحت المراجعة <b>{totals ? arDigits(totals.pending) : '—'}</b></span>
            <span><i className="dash-key unpaid" />لم يدفعوا <b>{totals ? arDigits(totals.unpaid) : '—'}</b></span>
          </div>
          {totals?.expected != null && (
            <div className="dash-bar-sub">من {money(totals.expected)} جنيه متوقعة</div>
          )}
        </div>

        <section className="pay-card pay-ledger" ref={ledgerRef} aria-label="الدفعات">
          <div className="pay-card-head">
            <span className="pay-card-title">الدفعات</span>
            <span className="pay-card-count">({arDigits(subs.length)})</span>
            <span className="grow" />
            <span className="pay-card-count">{allMonths ? 'كل الشهور' : fmtMonth(month)}</span>
          </div>
          {!subs.length && <p className="pay-empty">لا توجد اشتراكات هنا.</p>}
          {subs.map((s) => (
            <div className="pay-row" key={s._id}>
              <span className="dash-avatar" aria-hidden="true">{initialOf(s.student?.name || s.studentName)}</span>
              <div className="pay-row-main">
                <div className="pay-row-title">
                  <span>{s.student?.name || s.studentName || 'طالب محذوف'} · شهر {fmtMonth(s.month)}</span>
                  <b className="pay-amount">{s.amount} جنيه</b>
                </div>
                <div className="pay-row-sub">
                  {methodAr[s.method] || s.method} · {s.plan} · <span dir="ltr">{s.student?.phone || s.student?.email}</span>
                  {s.createdAt ? ` · ${fmtDateTime(s.createdAt)}` : ''}
                </div>
              </div>
              <div className="pay-row-end">
                {s.amountMatches === false && <span className="badge rejected">المبلغ غير مطابق</span>}
                <span className={`badge ${s.status}`}>{subStatusAr[s.status]}</span>
                <button className="btn small primary" onClick={() => setReview(s)}>مراجعة</button>
                {s.status !== 'void' && <button className="btn small" onClick={() => onArchive(s)}>أرشفة</button>}
              </div>
            </div>
          ))}
        </section>

        <section className="pay-card pay-unpaid" aria-label="لم يدفعوا">
          <div className="pay-card-head">
            <span className="pay-card-title">لم يدفعوا</span>
            <span className="pay-card-count">({arDigits(unpaid.length)})</span>
            <span className="grow" />
            {unpaid.length > 0 && (
              <button className="btn small primary" disabled={fees.busy === 'all'} onClick={() => fees.remind(null)}>
                {fees.busy === 'all' ? 'جارٍ الإرسال...' : 'تذكير كل المتأخرين'}
              </button>
            )}
          </div>
          {!d && <p className="pay-empty">…</p>}
          {d && !unpaid.length && <p className="pay-empty">الجميع دفعوا هذا الشهر.</p>}
          {unpaid.map((u) => (
            <div className="pay-row" key={u._id} data-student={u.name}>
              <span className="dash-avatar" aria-hidden="true">{initialOf(u.name)}</span>
              <div className="pay-row-main">
                <div className="pay-row-title"><span>{u.name}</span></div>
                <div className="pay-row-sub">
                  {u.phone ? <span dir="ltr">{u.phone}</span> : null}
                  {u.phone ? ' · ' : ''}
                  {reminderLine(u)}
                </div>
              </div>
              <div className="pay-row-end">
                {u.rejected && <span className="badge rejected">التحويل مرفوض</span>}
                <button className="btn small" disabled={fees.busy === u._id} onClick={() => fees.remind(u._id)}>
                  {fees.busy === u._id ? '...' : 'تذكير'}
                </button>
              </div>
            </div>
          ))}
        </section>

        <aside className="pay-side2">
          <div className="dash-card">
            <div className="dash-card-head">تحت المراجعة <span className="dash-pill">{arDigits(pending.length)}</span></div>
            {!pending.length && <p className="pay-empty">لا شيء بانتظار المراجعة.</p>}
            {pending.map((u) => (
              <div className="pay-side-row" key={u._id}>
                <div>
                  <div className="pay-side-name">{u.name}</div>
                  <div className="pay-side-sub">{methodAr[u.method] || u.method}</div>
                </div>
                <div className="pay-amount">{money(u.amount)} جنيه</div>
              </div>
            ))}
            {pending.length > 0 && (
              <button type="button" className="dash-link pay-link-btn" onClick={openPendingLedger}>
                مراجعة الدفعة <span aria-hidden="true">←</span>
              </button>
            )}
          </div>

          <div className="dash-card">
            <div className="dash-card-head">دفعوا <span className="dash-pill">{arDigits(paid.length)}</span></div>
            {!paid.length && <p className="pay-empty">لم يدفع أحد بعد.</p>}
            {paid.map((u) => (
              <div className="pay-side-row" key={u._id}>
                <div className="pay-side-name">{u.name}</div>
                <div className="pay-amount">{money(u.amount)} جنيه</div>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {review && <PaymentReview sub={review} onClose={() => setReview(null)} onReview={onReview} />}
    </div>
  );
}

function Users({ onPending }) {
  const [users, setUsers] = useState([]);
  const [focusId, setFocusId] = useState('');
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role: 'teacher', teacherId: '' });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [q, setQ] = useState('');
  const [roleF, setRoleF] = useState('');
  const [statusF, setStatusF] = useState('');
  const [profileEdit, setProfileEdit] = useState(null); // teacher id being edited
  const [bioDraft, setBioDraft] = useState('');
  const [pBusy, setPBusy] = useState(false);
  const [cropUser, setCropUser] = useState(null);
  const [idEdit, setIdEdit] = useState(null); // user id whose name/phone is open
  const [nameDraft, setNameDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [tempPass, setTempPass] = useState(null); // shown once, never stored on the screen
  const [histUser, setHistUser] = useState(null);
  const [hist, setHist] = useState([]);
  const [histBusy, setHistBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Which card action is talking to the API right now, as `${userId}:${key}`.
  const [busyAct, setBusyAct] = useState('');

  // The tap has to look like it landed, including a quick one on a phone, so a press mark
  // stays up for a moment even when the action itself is instant.
  useEffect(() => {
    let timer = null;
    const onDown = (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.user-card-actions .btn') : null;
      if (!btn) return;
      clearTimeout(timer);
      btn.classList.add('is-pressed');
      timer = setTimeout(() => btn.classList.remove('is-pressed'), 450);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, []);

  async function actBusy(u, key, fn) {
    setBusyAct(`${u._id}:${key}`);
    try {
      await fn();
    } finally {
      setBusyAct('');
    }
  }

  // The funnel closes on a click outside it or on Escape, the same menu as المدفوعات.
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onDown = (e) => {
      if (!e.target.closest || !e.target.closest('.dash-filter-wrap')) setFiltersOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setFiltersOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

  // The cards keep the room they have today; the summary column needs the wider shell column.
  useEffect(() => {
    document.body.classList.add('qa-wide-users');
    return () => document.body.classList.remove('qa-wide-users');
  }, []);

  const load = useCallback(() => {
    api('/api/users').then((d) => {
      setUsers(d.users);
      setTeachers(d.users.filter((u) => u.role === 'teacher'));
    }).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function create(e) {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await api('/api/users', { method: 'POST', body: { ...form, teacherId: form.teacherId || undefined } });
      setMsg('تم إنشاء الحساب');
      toast('تم إنشاء الحساب.');
      setForm({ name: '', email: '', password: '', phone: '', role: 'teacher', teacherId: '' });
      load();
    } catch (err) {
      setError(err.message);
      toast(err.message, { type: 'error' });
    }
  }

  async function toggleActive(u) {
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { active: !u.active } });
      toast(u.active ? 'تم إيقاف الحساب.' : 'تم تفعيل الحساب.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  async function remove(u) {
    if (!(await askConfirm({ message: `هل تريد حذف ${u.name}؟`, danger: true }))) return;
    try {
      await api(`/api/users/${u._id}`, { method: 'DELETE' });
      toast('تم حذف المستخدم.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  async function assignTeacher(u, teacherId) {
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { teacherId } });
      toast('تم تحديث المعلم.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  async function saveIdentity(u) {
    setError('');
    setMsg('');
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { name: nameDraft.trim(), phone: phoneDraft.trim() } });
      setMsg('تم تحديث الاسم والهاتف.');
      toast('تم تحديث البيانات.');
      setIdEdit(null);
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  async function saveBio(u) {
    setError('');
    setPBusy(true);
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { bio: bioDraft.trim() } });
      toast('تم تحديث النبذة.');
      setProfileEdit(null);
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    } finally {
      setPBusy(false);
    }
  }

  async function savePhoto(u, dataUrl) {
    setError('');
    setPBusy(true);
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { photo: dataUrl } });
      toast('تم تحديث الصورة.');
      setCropUser(null);
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    } finally {
      setPBusy(false);
    }
  }

  async function clearPhoto(u) {
    setError('');
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { photo: '' } });
      toast('تم حذف الصورة.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  // The decision the «الطلبات» tab makes, offered on the card الرئيسية sends the admin to,
  // so a registration request can be accepted from the screen its row opens.
  async function decideApproval(u, approval) {
    if (approval === 'rejected' && !(await askConfirm({ message: `رفض طلب ${u.name}؟`, danger: true }))) return;
    setError('');
    setMsg('');
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { approval } });
      setMsg(approval === 'approved' ? 'تم قبول الطلب.' : 'تم رفض الطلب.');
      toast(approval === 'approved' ? 'تم قبول الطلب.' : 'تم رفض الطلب.');
      load();
      onPending?.();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  // A temporary password without a waiting request: the person called and cannot get in.
  // Shown once here, then only a hash is kept.
  async function issueTempPassword(u) {
    if (!(await askConfirm({ message: `إصدار كلمة مرور مؤقتة لـ ${u.name}؟ كل جلساته الحالية هتتوقف، وهيتطلب تغييرها أول دخول.` }))) return;
    setError('');
    setMsg('');
    try {
      const d = await api(`/api/users/${u._id}/temp-password`, { method: 'POST' });
      setTempPass({ name: d.name || u.name, tempPassword: d.tempPassword, phone: d.phone || '' });
      toast('تم إصدار كلمة المرور.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  // Every attendance mark for one student, newest first.
  async function openHistory(u) {
    setHistUser(u);
    setHist([]);
    setHistBusy(true);
    setError('');
    try {
      const d = await api(`/api/progress?studentId=${u._id}`);
      setHist((d.progress || []).filter((e) => e.type === 'attendance'));
    } catch (e) {
      setError(e.message);
    } finally {
      setHistBusy(false);
    }
  }

  const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };
  const [showNew, setShowNew] = useState(false);

  // الرئيسية hands a person over here: one card, already filtered, instead of a new screen.
  useEffect(() => {
    const onFind = (e) => {
      const d = e.detail || {};
      setShowNew(false);
      setRoleF('');
      setStatusF('');
      setFocusId(d.id || '');
      setQ(d.name || '');
    };
    window.addEventListener('qa:find-user', onFind);
    return () => window.removeEventListener('qa:find-user', onFind);
  }, []);

  // The hand-off carries the id as well as the name: mark that exact card and bring it into
  // view, so a repeated name cannot leave the admin guessing which one he clicked.
  const focusScrolled = useRef('');
  useEffect(() => {
    if (!focusId || focusScrolled.current === focusId) return;
    const el = document.querySelector('.user-card.focus');
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    focusScrolled.current = focusId;
  }, [focusId, users]);

  return (
    <div className="users-page">
      {showNew && (
      <form className="card form-card" onSubmit={create}>
        <h3>حساب جديد</h3>
        <div className="grid2">
          <label>النوع
            <select value={form.role} onChange={set('role')}>
              <option value="teacher">معلم</option>
              <option value="student">طالب</option>
              <option value="admin">إدارة</option>
            </select>
          </label>
          <label>الاسم
            <input value={form.name} onChange={set('name')} required />
          </label>
          <label>البريد الإلكتروني
            <input type="email" value={form.email} onChange={set('email')} required dir="ltr" />
          </label>
          <label>كلمة المرور
            <input value={form.password} onChange={set('password')} required minLength={6} dir="ltr" />
          </label>
          <label>رقم واتساب
            <input value={form.phone} onChange={set('phone')} dir="ltr" />
          </label>
          {form.role === 'student' && (
            <label>المعلم المسؤول
              <select value={form.teacherId} onChange={set('teacherId')}>
                <option value="">بدون</option>
                {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {error && <div className="error">{error}</div>}
        {msg && <div className="success">{msg}</div>}
        <div className="row-actions">
          <button className="btn primary">إنشاء</button>
          <button type="button" className="btn small" onClick={() => setShowNew(false)}>إلغاء</button>
        </div>
      </form>
      )}

      <div className="pay-head">
        <div className="pay-head-l">
          <h1 className="dash-h1">المستخدمون</h1>
          <div className="pay-sub">حسابات الطلاب والمعلمين والإدارة</div>
        </div>
        {!showNew && (
          <button type="button" className="btn primary" onClick={() => setShowNew(true)}>+ حساب جديد</button>
        )}
      </div>
      <div className="dash-toolbar users-tools">
        <div className="dash-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.6-3.6" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setFocusId('');
            }}
            placeholder="ابحث بالاسم أو البريد أو الهاتف"
            aria-label="بحث في المستخدمين بالاسم أو البريد أو الهاتف"
          />
          {(roleF || statusF) && (
            <button
              type="button"
              className="dash-filter-chip"
              title="إلغاء التصفية"
              onClick={() => { setRoleF(''); setStatusF(''); }}
            >
              {[roleF ? roleAr[roleF] : '', statusF ? USER_STATUS_LABEL[statusF] : ''].filter(Boolean).join(' · ')}
              <span aria-hidden="true">×</span>
            </button>
          )}
          <div className="dash-filter-wrap">
            <button
              type="button"
              className="dash-filter-btn"
              aria-expanded={filtersOpen}
              aria-haspopup="menu"
              aria-label="تصفية المستخدمين"
              title="تصفية"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 5h18l-7 8v6l-4 2v-8z" />
              </svg>
            </button>
            {filtersOpen && (
              <div className="dash-filter-menu" role="menu">
                <div className="dash-filter-group">الدور</div>
                {USER_ROLE_FILTERS.map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    role="menuitemradio"
                    aria-checked={roleF === v}
                    className={`dash-filter-item ${roleF === v ? 'on' : ''}`}
                    onClick={() => setRoleF(v)}
                  >
                    {l} ({v ? users.filter((u) => u.role === v).length : users.length})
                  </button>
                ))}
                <div className="dash-filter-group">الحالة</div>
                {USER_STATUS_FILTERS.map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    role="menuitemradio"
                    aria-checked={statusF === v}
                    className={`dash-filter-item ${statusF === v ? 'on' : ''}`}
                    onClick={() => setStatusF(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {(() => {
        const attention = users.filter((u) => !u.active || u.approval === 'rejected');
        const suspendedCount = users.filter((u) => !u.active).length;
        const s = q.trim().toLowerCase();
        const shown = users.filter((u) => {
          if (roleF && u.role !== roleF) return false;
          if (statusF === 'active' && !(u.active && u.approval !== 'pending')) return false;
          if (statusF === 'suspended' && u.active) return false;
          if (statusF === 'pending' && u.approval !== 'pending') return false;
          if (s && !`${u.name} ${u.email} ${u.phone || ''}`.toLowerCase().includes(s)) return false;
          return true;
        });
        return (
          <>
            <div className="users-grid">
              <div className="users-main">
                <div className="users-list-head">
                  <span className="pay-card-title">الحسابات</span>
                  <span className="pay-card-count">({users.length})</span>
                  <span className="grow" />
                  <span className="pay-card-count">{shown.length} من {users.length}</span>
                </div>
                {shown.length === 0 && <p className="muted">لا توجد نتائج مطابقة.</p>}
                <div className="user-cards">
              {shown.map((u) => (
                <div className={`card user-card ${focusId && u._id === focusId ? 'focus' : ''}`} key={u._id}>
                  <div className="user-card-body">
                    <div className="user-head">
                      {u.photoUrl
                        ? <img className="avatar avatar-img" src={u.photoUrl} alt="" />
                        : <div className={`avatar av-${u.role}`}>{((u.name || '?').replace(/[^\p{L}\p{N}]/gu, '').charAt(0) || '?')}</div>}
                      <div className="user-id">
                        <strong>{u.name}</strong>
                        <span className="badge role">{roleAr[u.role]}</span>
                      </div>
                    </div>
                    <div className="user-info muted" dir="ltr">{u.email}</div>
                    {u.phone && <div className="user-info muted" dir="ltr">{u.phone}</div>}
                    <div className="user-badges">
                      {!u.active && <span className="badge cancelled">موقوف</span>}
                      {u.approval === 'pending' && <span className="badge scheduled">بانتظار الموافقة</span>}
                      {u.approval === 'rejected' && <span className="badge cancelled">مرفوض</span>}
                      {u.active && u.approval !== 'pending' && u.approval !== 'rejected' && <span className="badge done">نشط</span>}
                    </div>
                    {u.role === 'teacher' && u.bio && <div className="user-bio">{u.bio}</div>}
                    {u.role === 'teacher' && profileEdit === u._id && (
                      <div className="bio-editor">
                        <textarea
                          rows={3}
                          maxLength={400}
                          placeholder="نبذة مختصرة عن المعلم"
                          value={bioDraft}
                          onChange={(e) => setBioDraft(e.target.value)}
                        />
                        <label className="btn small" style={{ cursor: 'pointer' }}>
                          تغيير الصورة
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) setCropUser({ user: u, file: f });
                            }}
                          />
                        </label>
                        <div className="btn-row">
                          <button className="btn small primary" disabled={pBusy} onClick={() => saveBio(u)}>{pBusy ? '...' : 'حفظ النبذة'}</button>
                          {u.photoUrl && <button className="btn small" onClick={() => clearPhoto(u)}>حذف الصورة</button>}
                          <button className="btn small" onClick={() => setProfileEdit(null)}>إلغاء</button>
                        </div>
                      </div>
                    )}
                    {idEdit === u._id && (
                      <div className="bio-editor">
                        <label>الاسم
                          <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} />
                        </label>
                        <label>الهاتف
                          <input value={phoneDraft} onChange={(e) => setPhoneDraft(e.target.value)} dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" />
                        </label>
                        <div className="btn-row">
                          <button className="btn small primary" onClick={() => saveIdentity(u)}>حفظ</button>
                          <button className="btn small" onClick={() => setIdEdit(null)}>إلغاء</button>
                        </div>
                      </div>
                    )}
                    {u.role === 'student' && (
                      <label className="inline">المعلم:
                        <select value={u.teacher?._id || u.teacher || ''} onChange={(e) => assignTeacher(u, e.target.value)}>
                          <option value="">بدون</option>
                          {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                  {u.role !== 'admin' && (
                    <div className="btn-row user-card-actions">
                      {u.approval === 'pending' && (
                        <>
                          <button className={`btn small primary ${busyAct === `${u._id}:approve` ? 'is-busy' : ''}`} onClick={() => actBusy(u, 'approve', () => decideApproval(u, 'approved'))}>موافقة</button>
                          <button className={`btn small danger ${busyAct === `${u._id}:reject` ? 'is-busy' : ''}`} onClick={() => actBusy(u, 'reject', () => decideApproval(u, 'rejected'))}>رفض</button>
                        </>
                      )}
                      {u.role === 'teacher' && (
                        <button
                          className="btn small"
                          onClick={() => {
                            if (profileEdit === u._id) { setProfileEdit(null); return; }
                            setProfileEdit(u._id);
                            setBioDraft(u.bio || '');
                          }}
                        >
                          نبذة وصورة
                        </button>
                      )}
                      <button
                        className="btn small"
                        onClick={() => {
                          if (idEdit === u._id) { setIdEdit(null); return; }
                          setIdEdit(u._id);
                          setNameDraft(u.name || '');
                          setPhoneDraft(u.phone || '');
                        }}
                      >
                        الاسم والهاتف
                      </button>
                      <button className={`btn small ${busyAct === `${u._id}:temp` ? 'is-busy' : ''}`} onClick={() => actBusy(u, 'temp', () => issueTempPassword(u))}>كلمة مرور مؤقتة</button>
                      {u.role === 'student' && (
                        <button className={`btn small ${busyAct === `${u._id}:history` ? 'is-busy' : ''}`} onClick={() => actBusy(u, 'history', () => openHistory(u))}>سجل الحضور</button>
                      )}
                      <button className={`btn small ${busyAct === `${u._id}:active` ? 'is-busy' : ''}`} onClick={() => actBusy(u, 'active', () => toggleActive(u))}>{u.active ? 'إيقاف' : 'تفعيل'}</button>
                      <button className={`btn small danger ${busyAct === `${u._id}:del` ? 'is-busy' : ''}`} onClick={() => actBusy(u, 'del', () => remove(u))}>حذف</button>
                    </div>
                  )}
                </div>
              ))}
                </div>
              </div>

              <aside className="users-side">
                <div className="dash-card">
                  <div className="dash-card-head">نظرة سريعة</div>
                  <div className="dash-stats">
                    <div><b>{users.length}</b><span>حسابًا</span></div>
                    <div><b>{users.filter((u) => u.role === 'student').length}</b><span>طالبًا</span></div>
                    <div><b>{users.filter((u) => u.role === 'teacher').length}</b><span>معلمين</span></div>
                    <div><b>{users.filter((u) => u.role === 'admin').length}</b><span>إدارة</span></div>
                  </div>
                </div>

                <div className="dash-card">
                  <div className="dash-card-head">
                    تحت انتباهك
                    {attention.length > 0 && <span className="dash-pill">{attention.length}</span>}
                  </div>
                  {attention.length === 0 && <p className="pay-empty">لا شيء يحتاج انتباهك.</p>}
                  {attention.slice(0, 5).map((u) => (
                    <div className="pay-side-row" key={u._id}>
                      <div className="pay-side-name">{u.name}</div>
                      <span className="badge cancelled">{u.approval === 'rejected' ? 'مرفوض' : 'موقوف'}</span>
                    </div>
                  ))}
                  {suspendedCount > 0 && (
                    <button
                      type="button"
                      className="dash-link pay-link-btn"
                      onClick={() => setStatusF('suspended')}
                    >
                      اعرض الموقوفين <span aria-hidden="true">←</span>
                    </button>
                  )}
                </div>
              </aside>
            </div>
          </>
        );
      })()}
      {tempPass && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setTempPass(null)}>
          <div className="modal">
            <div className="modal-head">
              <strong>كلمة مرور مؤقتة</strong>
              <button type="button" className="btn small" onClick={() => setTempPass(null)}>إغلاق</button>
            </div>
            <p className="muted">
              كلمة المرور لـ {tempPass.name}. تظهر مرة واحدة فقط، وصلاحيتها أسبوع، وتتغير أول دخول.
            </p>
            <div className="temp-pass" dir="ltr">{tempPass.tempPassword}</div>
            <div className="btn-row">
              <button
                type="button"
                className="btn small primary"
                onClick={() => navigator.clipboard && navigator.clipboard.writeText(tempPass.tempPassword)}
              >
                نسخ
              </button>
              {tempPass.phone && <span className="muted" dir="ltr">{tempPass.phone}</span>}
            </div>
          </div>
        </div>
      )}
      {histUser && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setHistUser(null)}>
          <div className="modal">
            <div className="modal-head">
              <strong>سجل حضور {histUser.name}</strong>
              <button type="button" className="btn small" onClick={() => setHistUser(null)}>إغلاق</button>
            </div>
            {histBusy && <p className="muted">جارٍ التحميل...</p>}
            {!histBusy && !hist.length && <p className="muted">لا يوجد حضور مسجل بعد.</p>}
            {!histBusy && hist.length > 0 && (
              <div className="hist-list">
                <p className="muted">حضر {arDigits(hist.filter((e) => e.status !== 'absent').length)} حصة{hist.some((e) => e.status === 'absent') ? `، وغاب عن ${arDigits(hist.filter((e) => e.status === 'absent').length)}` : ''}.</p>
                {hist.slice(0, 40).map((e) => (
                  <div className="hist-row" key={e._id}>
                    <span>{fmtDate(e.date)}</span>
                    <span className="muted">{e.status === 'absent' ? 'غائب' : 'حاضر'}</span>
                    <span className="muted">{e.teacher?.name ? `سجّلها ${e.teacher.name}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {cropUser && (
        <PhotoCrop
          file={cropUser.file}
          title={`صورة ${cropUser.user.name}`}
          onCancel={() => setCropUser(null)}
          onSave={(dataUrl) => savePhoto(cropUser.user, dataUrl)}
        />
      )}
    </div>
  );
}

// Who belongs on a class roster: approved and not stopped. An account that is still waiting
// for approval, or was rejected, is not a student of the academy yet.
const isRosteredStudent = (u) => u.active !== false && (u.approval === 'approved' || !u.approval);

function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [students, setStudents] = useState([]);
  const [marks, setMarks] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);

  const load = useCallback(() => {
    api('/api/sessions').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  // The roster is the school's approved, active students: a rejected or stopped account is
  // not on a class list.
  useEffect(() => {
    api('/api/users?role=student')
      .then((d) => setStudents((d.users || []).filter(isRosteredStudent)))
      .catch(() => {});
  }, []);

  // One request draws every roster on the screen: the marks for the classes shown.
  const loadMarks = useCallback(() => {
    const sessionIds = sessions.map((s) => s._id).filter(Boolean);
    const ids = students.map((st) => st._id);
    if (!sessionIds.length || !ids.length) {
      setMarks({});
      return;
    }
    api(`/api/progress/attendance?sessionIds=${sessionIds.join(',')}&studentIds=${ids.join(',')}`)
      .then((d) => {
        const next = {};
        for (const m of d.marks || []) next[`${m.student}|${m.session}`] = { status: m.status || 'present' };
        setMarks(next);
      })
      .catch(() => {});
  }, [sessions, students]);
  useEffect(loadMarks, [loadMarks]);

  // Each class keeps its own mark: marking this class never touches another class of the day.
  async function mark(session, student, status) {
    const key = `${student._id}|${session._id}`;
    setBusyKey(key);
    setError('');
    try {
      await api('/api/progress', {
        method: 'POST',
        body: { studentId: student._id, date: session.date, type: 'attendance', sessionId: session._id, status },
      });
      setMarks((m) => ({ ...m, [key]: { status } }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey('');
    }
  }

  // A class with no students listed is for everyone, so its roster is the whole school.
  const rosterOf = (s) => (s.students && s.students.length
    ? students.filter((st) => s.students.some((x) => String(x._id || x) === String(st._id)))
    : students);

  async function remove(id) {
    if (!(await askConfirm({ message: 'هل تريد حذف الحصة؟', danger: true }))) return;
    try {
      await api(`/api/sessions/${id}`, { method: 'DELETE' });
      toast('تم حذف الحصة.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  async function setStatus(id, status) {
    try {
      await api(`/api/sessions/${id}`, { method: 'PATCH', body: { status } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <SessionForm isAdmin onCreated={load} />
      {error && <div className="error">{error}</div>}
      <h3>كل الحصص</h3>
      <SessionList sessions={sessions} attendance={{ rosterOf, marks, onMark: mark, busyKey }} actions={(s) => (
        <>
          <button className="btn small" onClick={() => setEdit(s)}>تعديل</button>
          {s.status === 'scheduled' && <button className="btn small" onClick={() => setStatus(s._id, 'done')}>تمت</button>}
          {s.status === 'scheduled' && <button className="btn small" onClick={() => setStatus(s._id, 'cancelled')}>إلغاء</button>}
          <button className="btn small danger" onClick={() => remove(s._id)}>مسح</button>
        </>
      )} />
      {edit && <SessionEdit session={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}

const levelAr = { beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدم' };

function Registrations({ onChange }) {
  const [list, setList] = useState([]);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(() => {
    api('/api/users?approval=pending').then((d) => {
      setList(d.users);
      setLoaded(true);
      onChange?.(d.users.length);
    }).catch((e) => setError(e.message));
  }, [onChange]);
  useEffect(load, [load]);

  async function decide(u, approval) {
    if (approval === 'rejected' && !(await askConfirm({ message: `رفض طلب ${u.name}؟`, danger: true }))) return;
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { approval } });
      toast(approval === 'approved' ? 'تم قبول الطلب.' : 'تم رفض الطلب.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  return (
    <div>
      <h3>طلبات التسجيل</h3>
      {error && <div className="error">{error}</div>}
      {loaded && list.length === 0 && <p className="muted">لا توجد طلبات بانتظار المراجعة.</p>}
      <div className="list">
        {list.map((u) => (
          <div className="card row-card" key={u._id}>
            <div className="row-main">
              <strong>{u.name} <span className="badge scheduled">بانتظار الموافقة</span></strong>
              <span className="muted" dir="ltr">{u.email}{u.phone ? ` - ${u.phone}` : ''}</span>
              <span>العمر: {u.age || '-'} | المستوى: {levelAr[u.quranLevel] || '-'}</span>
              <span>عرف الأكاديمية من: {u.heardFrom || '-'}</span>
              {u.regNotes && <span className="muted">ملاحظات: {u.regNotes}</span>}
              <span className="muted">سجّل: {fmtDateTime(u.createdAt)}</span>
            </div>
            <div className="row-side">
              <button className="btn small primary" onClick={() => decide(u, 'approved')}>موافقة</button>
              <button className="btn small danger" onClick={() => decide(u, 'rejected')}>رفض</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const SCOPES = [
  { key: 'students', label: 'طلاب', tab: 'المستخدمون' },
  { key: 'teachers', label: 'معلمون', tab: 'المعلمون' },
  { key: 'pending', label: 'بانتظار الموافقة', tab: 'الطلبات' },
  { key: 'unpaid', label: 'لم يدفعوا', tab: 'المدفوعات' },
];

const digitsOnly = (s) => String(s || '').replace(/[^\d]/g, '');

// One phone shape in every list: the local 11-digit number, whatever was stored.
function fmtPhone(p) {
  const d = digitsOnly(p);
  if (!d) return '';
  if (d.length === 12 && d.startsWith('20')) return `0${d.slice(2)}`;
  return d;
}

// Arabic counts need four shapes, not one: ١ طالب، ٢ طالبان، ١٠ طلاب، ٢١ طالبًا.
function arWord(n, forms) {
  const v = Number(n) || 0;
  const t = v % 100;
  if (v === 2) return forms.two;
  if (t >= 3 && t <= 10) return forms.few;
  if (t === 0 || t === 1) return forms.one;
  return forms.many;
}
const WORD_STUDENT = { one: 'طالب', two: 'طالبان', few: 'طلاب', many: 'طالبًا' };
const WORD_TEACHER = { one: 'معلم', two: 'معلمان', few: 'معلمين', many: 'معلمًا' };
const WORD_CLASS = { one: 'حصة', two: 'حصتان', few: 'حصص', many: 'حصة' };

function Chevron({ up }) {
  return (
    <svg className={`dash-chev ${up ? 'up' : ''}`} viewBox="0 0 24 24" width="16" height="16"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 6l-6 6 6 6" />
    </svg>
  );
}

// A row that leaves the home for another screen says so with an outward arrow. The chevron
// stays for what opens right here (a card panel, a modal), so the two never look the same.
function OpenMark() {
  return (
    <svg className="dash-open-mark" viewBox="0 0 24 24" width="15" height="15" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6" />
      <path d="M20 4l-8 8" />
      <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </svg>
  );
}

// A person is a row you can open on their card in «المستخدمون»: the outward arrow and the
// press state say so before you try.
function PersonRow({ u, tag, warn, sub, onOpen }) {
  const teacher = u.teacher && typeof u.teacher === 'object' ? u.teacher.name : '';
  const label = tag || (warn ? 'بدون معلم' : teacher);
  const body = (
    <>
      <span className="dash-avatar" aria-hidden="true">{(u.name || '؟').trim().charAt(0)}</span>
      <span className="dash-person-main">
        <b>{u.name || '-'}</b>
        <span className="dash-person-sub" dir="ltr">{fmtPhone(u.phone) || '-'}</span>
        {sub ? <span className="dash-person-sub">{sub}</span> : null}
      </span>
      {label ? <span className={`dash-tag ${warn && !tag ? 'warn' : ''}`}>{label}</span> : null}
      {onOpen ? <OpenMark /> : null}
    </>
  );
  if (!onOpen) return <div className="dash-person">{body}</div>;
  return (
    <button type="button" className="dash-person tappable" onClick={() => onOpen(u)}>
      {body}
    </button>
  );
}

// A card that opens its list underneath, on this same screen. The number is the anchor, the
// link says what the press will do, and while the list is open the link reads «إغلاق».
function Tile({ id, label, num, sub, link, open, onToggle, primary, panelId }) {
  const isOpen = open === id;
  const n = Number(num) || 0;
  return (
    <button
      type="button"
      className={`dash-tile ${primary ? 'primary' : ''} ${isOpen ? 'on' : ''}`}
      aria-expanded={isOpen}
      aria-controls={panelId}
      onClick={() => onToggle(id)}
    >
      <span className="dash-tile-top">
        <span className="dash-tile-label">{label}</span>
        <span className={`dash-tile-num ${n ? '' : 'zero'}`}>{n.toLocaleString('ar-EG')}</span>
      </span>
      <span className="dash-tile-sub">{sub}</span>
      <span className="dash-tile-foot">
        <span className="dash-tile-link">
          {isOpen ? 'إغلاق' : link}
          <span className="dash-tile-chev" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
              strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </span>
        </span>
      </span>
    </button>
  );
}

function PanelFoot({ tab, onClose }) {
  return (
    <div className="dash-panel-foot">
      <button type="button" className="dash-link" onClick={onClose}>إغلاق</button>
      <button type="button" className="dash-link ghost" onClick={() => window.dispatchEvent(new CustomEvent('qa:tab', { detail: tab }))}>
        فتح تبويب «{tab}»
      </button>
    </div>
  );
}

// In-page state on الرئيسية belongs to the browser history: every chip, every panel, every
// modal and the hand-off to «المستخدمون» gets its own entry, so the phone's back button closes
// what was opened instead of leaving the app. The state lives outside the component because
// switching tabs unmounts the dashboard, and coming back has to land on the same screen.
const DASH_KEY = 'qaDash';
const dashState = { scope: '', q: '', open: '', review: null, editSession: null, tab: 'home', depth: 0 };
const dashListeners = new Set();

function dashEmit() {
  const snapshot = { ...dashState };
  dashListeners.forEach((fn) => fn(snapshot));
}

function dashEntry() {
  const { scope, q, open, review, editSession, tab, depth } = dashState;
  return { scope, q, open, review, editSession, tab, depth };
}

// Stamp the entry we are on with the state it should restore when it is reached again.
function dashStamp() {
  window.history.replaceState({ ...(window.history.state || {}), [DASH_KEY]: dashEntry() }, '', window.location.href);
}

// A change that opens nothing new: typing in the search box.
function dashReplace(patch) {
  Object.assign(dashState, patch);
  dashStamp();
  dashEmit();
}

// One entry per opened thing. Back pops it and restores what the entry carries.
function dashPush(patch) {
  Object.assign(dashState, patch, { depth: dashState.depth + 1 });
  window.history.pushState({ [DASH_KEY]: dashEntry() }, '', window.location.href);
  dashEmit();
}

// Closing goes back through history so the stack stays balanced. With nothing of ours left to
// pop (a screen restored from an older entry) the change is applied where it stands.
function dashBack(patch) {
  if (dashState.depth > 0) window.history.back();
  else dashReplace(patch);
}

// A tab switch is a screen change of its own. The entry we are standing on has to say which
// screen it belongs to, and nothing opened on the old screen survives the switch. Without
// this the entry keeps saying «المستخدمون» after the admin is back on الرئيسية, and the next
// close pops it and drops him on المستخدمون.
function dashTab(tab) {
  if (dashState.tab === tab) return;
  Object.assign(dashState, { tab, open: '', review: null, editSession: null, depth: 0 });
  dashStamp();
  dashEmit();
}

let dashHooked = false;
function dashHook() {
  if (dashHooked) return;
  dashHooked = true;
  dashStamp();
  window.addEventListener('popstate', (e) => {
    const s = e.state && e.state[DASH_KEY];
    if (!s) return;
    Object.assign(dashState, {
      scope: s.scope || '',
      q: s.q || '',
      open: s.open || '',
      review: s.review || null,
      editSession: s.editSession || null,
      tab: s.tab || 'home',
      depth: Number(s.depth) || 0,
    });
    dashEmit();
    window.dispatchEvent(new CustomEvent('qa:tab', { detail: s.tab === 'users' ? 'المستخدمون' : 'الرئيسية' }));
  });
}

function Dashboard() {
  const [d, setD] = useState(null);
  const [people, setPeople] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [error, setError] = useState('');
  // The dashboard's own screen state comes from the history store above, so it survives a tab
  // switch and a back press can put it back exactly as it was.
  const [ui, setUI] = useState(() => ({ ...dashState }));
  useEffect(() => {
    dashListeners.add(setUI);
    return () => { dashListeners.delete(setUI); };
  }, []);
  // The filter menu closes on a press anywhere else, or on Escape, like any popover.
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onDown = (e) => {
      if (!e.target.closest || !e.target.closest('.dash-filter-wrap')) setFiltersOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setFiltersOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

  // الرئيسية takes a wider column than the rest of the admin screens. The shell keeps its own
  // width for every other tab, so the class lives only as long as this screen is mounted.
  useEffect(() => {
    document.body.classList.add('qa-wide-home');
    return () => document.body.classList.remove('qa-wide-home');
  }, []);
  const { scope, q, open, review, editSession } = ui;

  // Opening a tile brings its panel into view, so on a phone he lands on the content itself.
  const panelRef = useRef(null);
  useEffect(() => {
    const el = panelRef.current;
    if (!open || !el) return;
    const head = 88;
    const r = el.getBoundingClientRect();
    if (r.top >= head && r.bottom <= window.innerHeight) return;
    window.scrollTo({ top: Math.max(0, r.top + window.scrollY - head), behavior: 'smooth' });
  }, [open]);

  const load = useCallback(() => {
    api('/api/dashboard').then(setD).catch((e) => setError(e.message));
    api('/api/users').then((r) => setPeople(r.users || [])).catch(() => setPeople([]));
  }, []);
  useEffect(load, [load]);

  // A person opens on the card that already exists for them in «المستخدمون», filtered to them.
  // The tab mounts fresh, so the filter is handed over once it is on screen.
  const openStudent = (u) => {
    dashPush({ tab: 'users' });
    window.dispatchEvent(new CustomEvent('qa:tab', { detail: 'المستخدمون' }));
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('qa:find-user', { detail: { id: u._id, name: u.name || '' } }));
    }, 120);
  };

  async function onReview(sub, status, adminNote) {
    await api(`/api/subscriptions/${sub._id}`, { method: 'PATCH', body: { status, adminNote } });
    dashBack({ review: null });
    load();
  }

  // The home carries only what the row needs. The review modal also needs the receipt and the
  // plan snapshot, so the full record is fetched when the row is opened.
  async function openPayment(s) {
    try {
      const r = await api('/api/subscriptions?status=pending');
      const full = (r.subscriptions || []).find((x) => String(x._id) === String(s._id));
      dashPush({ review: full || s });
    } catch {
      dashPush({ review: s });
    }
  }

  if (error) return <div className="error">{error}</div>;
  if (!d) return <Skeleton variant="cards" rows={6} />;

  const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');
  // A row that is open closes by going back; a closed one opens a new entry.
  const toggle = (id) => (open === id ? dashBack({ open: '' }) : dashPush({ open: id }));

  const all = people || [];
  const approvedStudents = all.filter((u) => u.role === 'student' && u.approval !== 'pending' && u.approval !== 'rejected');
  const teachers = all.filter((u) => u.role === 'teacher');
  const pending = all.filter((u) => u.approval === 'pending');
  const unpaid = d.money.unpaidList || [];
  const pendingPays = d.money.latestPending || [];
  // اليوم's list comes from the same payload as its count, so the card, its subtitle and its
  // rows can never disagree.
  const todaysSessions = d.classes.todayList || [];
  // The rail's donut, from the two counts the dashboard already sends. Nothing new is fetched:
  // paid and unpaid are the same numbers the tiles and the list already use.
  const paidCount = Number(d.money.paidStudents) || 0;
  const unpaidCount = Number(d.money.unpaidStudents) || 0;
  const paidTotal = paidCount + unpaidCount;
  const paidPct = paidTotal ? Math.round((paidCount / paidTotal) * 100) : 0;
  const DONUT_R = 40;
  const DONUT_C = 2 * Math.PI * DONUT_R;

  const term = q.trim();
  const low = (s) => String(s || '').trim().toLowerCase();
  const matches = (u) => {
    if (!term) return true;
    if (low(u.name).includes(low(term))) return true;
    const t = digitsOnly(term);
    return t.length >= 3 && digitsOnly(u.phone).includes(t);
  };

  const source = scope === 'teachers' ? teachers
    : scope === 'pending' ? pending
      : scope === 'unpaid' ? unpaid
        : approvedStudents;
  const found = source.filter(matches);
  const shown = found.slice(0, 8);
  const activeScope = SCOPES.find((s) => s.key === scope);
  const anyNoTeacher = scope === 'students' && shown.some((u) => !u.teacher);

  // The four tiles and the panel each one opens. The panel renders as the next row of the same
  // grid, so it reads as that tile's own content instead of a card detached at the bottom.
  const TILES = [
    { id: 'requests', label: 'طلبات تسجيل', num: d.requests.pending, sub: 'بانتظار موافقتك', link: 'راجع الطلبات', primary: true },
    { id: 'payments', label: 'مدفوعات تحت المراجعة', num: d.money.pendingPayments, sub: 'بانتظار تأكيد التحويل', link: 'افتح المدفوعات' },
    {
      id: 'unpaid', label: 'طلاب لم يدفعوا هذا الشهر', num: d.money.unpaidStudents,
      sub: `من ${fmt(d.people.activeStudents)} ${arWord(d.people.activeStudents, WORD_STUDENT)} نشط`,
      link: 'اعرض القائمة',
    },
    {
      id: 'classes', label: 'حصص اليوم', num: d.classes.today,
      sub: `منتهية ${fmt(d.classes.done)} · ملغية ${fmt(d.classes.cancelled)} · القادمة ${fmt(d.classes.scheduled)}`,
      link: 'افتح الحصص',
    },
  ];

  const openPanel = open && (
    <div className="dash-panel-card" id={`dash-panel-${open}`} ref={panelRef} role="region">

              {open === 'requests' && (
                <>
                  {pending.length === 0 && <div className="dash-note">لا توجد طلبات بانتظار الموافقة.</div>}
                  {pending.slice(0, 8).map((u) => <PersonRow key={u._id} u={u} tag="بانتظار الموافقة" onOpen={openStudent} />)}
                  {pending.length > 8 && <div className="dash-note">يُعرض أول ٨ من {fmt(pending.length)}.</div>}
                  <PanelFoot tab="الطلبات" onClose={() => dashBack({ open: '' })} />
                </>
              )}
              {open === 'payments' && (
                <>
                  {pendingPays.length === 0 && <div className="dash-note">لا توجد مدفوعات بانتظار المراجعة.</div>}
                  {pendingPays.map((s) => (
                    <button type="button" className="dash-person tappable" key={s._id} onClick={() => openPayment(s)}>
                      <span className="dash-avatar" aria-hidden="true">{(s.student?.name || '؟').trim().charAt(0)}</span>
                      <span className="dash-person-main">
                        <b>{s.student?.name || '-'}</b>
                        <span className="dash-person-sub">شهر {fmtMonth(s.month)} · {fmt(s.amount)} · {s.method === 'instapay' ? 'إنستاباي' : 'فودافون كاش'}</span>
                      </span>
                      <Chevron />
                    </button>
                  ))}
                  {d.money.pendingPayments > pendingPays.length && (
                    <div className="dash-note">يُعرض أول {fmt(pendingPays.length)} من {fmt(d.money.pendingPayments)}.</div>
                  )}
                  <PanelFoot tab="المدفوعات" onClose={() => dashBack({ open: '' })} />
                </>
              )}
              {open === 'unpaid' && (
                <>
                  {unpaid.length === 0 && <div className="dash-note">الجميع دفعوا هذا الشهر.</div>}
                  {unpaid.map((u) => (
                    <PersonRow key={u._id} u={u} onOpen={openStudent}
                      sub={`شهر ${fmtMonth(d.month)}${d.money.monthlyPrice ? ` · المستحق ${fmt(d.money.monthlyPrice)} جنيه` : ''}`} />
                  ))}
                  {d.money.unpaidStudents > unpaid.length && (
                    <div className="dash-note">يُعرض أول {fmt(unpaid.length)} من {fmt(d.money.unpaidStudents)}.</div>
                  )}
                  <PanelFoot tab="المستخدمون" onClose={() => dashBack({ open: '' })} />
                </>
              )}
              {open === 'classes' && (
                <>
                  {todaysSessions.length === 0 && <div className="dash-note">لا توجد حصص اليوم.</div>}
                  {todaysSessions.map((s) => (
                    <button type="button" className="dash-person tappable" key={s._id} onClick={() => dashPush({ editSession: s })}>
                      <span className="dash-avatar" aria-hidden="true">ح</span>
                      <span className="dash-person-main">
                        <b>{s.title}</b>
                        <span className="dash-person-sub">{fmtTime(s.time)} · {s.teacher || '-'} · {fmt(s.students || 0)} {arWord(s.students || 0, WORD_STUDENT)}</span>
                      </span>
                      {s.status === 'done' && <span className="dash-tag">منتهية</span>}
                      {s.status === 'cancelled' && <span className="dash-tag warn">ملغية</span>}
                      <Chevron />
                    </button>
                  ))}
                  <PanelFoot tab="الحصص" onClose={() => dashBack({ open: '' })} />
                </>
              )}
    </div>
  );

  return (
    <div className="dash dash-home">
      <div className="dash-head">
        <h1 className="dash-h1">الرئيسية</h1>
        <span className="dash-date">{fmtDate(d.today)}</span>
      </div>

      {/* One full-width finder. The four filters live behind the funnel at its trailing end,
          and whichever one is on stays visible on the bar itself. */}
      <div className="dash-toolbar">
        <div className="dash-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.6-3.6" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              const v = e.target.value;
              if (!scope && v) dashPush({ q: v, scope: 'students' });
              else dashReplace({ q: v });
            }}
            placeholder="ابحث باسم الطالب أو رقم هاتفه"
            aria-label="بحث في الطلاب بالاسم أو الهاتف"
          />
          {activeScope && (
            <button
              type="button"
              className="dash-filter-chip"
              onClick={() => dashBack({ scope: '' })}
              title="إلغاء التصفية"
            >
              {activeScope.label}
              <span aria-hidden="true">×</span>
            </button>
          )}
          <div className="dash-filter-wrap">
            <button
              type="button"
              className="dash-filter-btn"
              aria-expanded={filtersOpen}
              aria-haspopup="menu"
              aria-label="تصفية القوائم"
              title="تصفية"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 6h16" />
                <path d="M7 12h10" />
                <path d="M10 18h4" />
              </svg>
            </button>
            {filtersOpen && (
              <div className="dash-filter-menu" role="menu">
                {SCOPES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={scope === s.key}
                    className={`dash-filter-item ${scope === s.key ? 'on' : ''}`}
                    onClick={() => {
                      setFiltersOpen(false);
                      if (scope === s.key) dashBack({ scope: '' });
                      else dashPush({ scope: s.key });
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {scope && (
        <div className="dash-list dash-list-card">
          <div className="dash-list-head">
            <span>{found.length ? `${fmt(found.length)} نتيجة` : term ? 'لا نتائج' : 'القائمة فارغة'}</span>
            {scope === 'unpaid' && <span>من أصل {fmt(d.money.unpaidStudents)}</span>}
          </div>
          {shown.map((u) => (
            <PersonRow key={u._id} u={u} onOpen={openStudent}
              tag={scope === 'pending' ? 'بانتظار الموافقة' : ''}
              warn={scope === 'students' && !u.teacher} />
          ))}
          {anyNoTeacher && <div className="dash-note">«بدون معلم» يعني طالبًا لم يُسنَد إلى معلم بعد.</div>}
          {found.length === 0 && (
            <div className="dash-note">
              {term ? 'لا يوجد أحد مطابق لهذا البحث.' : 'لا يوجد أحد في هذه القائمة.'}
            </div>
          )}
          <div className="dash-panel-foot">
            <button type="button" className="dash-link" onClick={() => dashBack({ scope: '' })}>إغلاق القائمة</button>
            {found.length > shown.length && activeScope && (
              <button type="button" className="dash-link ghost" onClick={() => window.dispatchEvent(new CustomEvent('qa:tab', { detail: activeScope.tab }))}>
                بقية القائمة في «{activeScope.tab}»
              </button>
            )}
          </div>
        </div>
      )}

      <div className="dash-grid">
        <section className="dash-main">
          <h4 className="dash-title">يحتاج إجراءك</h4>
          <div className="dash-tiles">
            {TILES.map((t) => (
              <Fragment key={t.id}>
                <Tile {...t} open={open} onToggle={toggle} panelId={`dash-panel-${t.id}`} />
                {open === t.id && openPanel}
              </Fragment>
            ))}
          </div>
        </section>

        <aside className="dash-side">
          <div className="dash-card">
            <div className="dash-card-head">إيراد {fmtMonth(d.month)}<span className="dash-pill">مؤكد</span></div>
            <div className="dash-money-big"><b>{fmt(d.money.revenueThisMonth)}</b><span>جنيه</span></div>
            <div className="dash-donut-row">
              <svg className="dash-donut" viewBox="0 0 96 96" width="96" height="96" role="img"
                aria-label={`دفعوا ${fmt(paidPct)}٪ هذا الشهر`}>
                <circle cx="48" cy="48" r={DONUT_R} fill="none" stroke="var(--track)" strokeWidth="10" />
                <circle cx="48" cy="48" r={DONUT_R} fill="none" stroke="var(--green-light)" strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${(paidPct / 100) * DONUT_C} ${DONUT_C}`}
                  transform="rotate(-90 48 48)" />
                <text className="dash-donut-pct" x="48" y="48" textAnchor="middle" dominantBaseline="central">
                  {fmt(paidPct)}٪
                </text>
              </svg>
              <div className="dash-donut-legend">
                <span><i className="dash-key paid" aria-hidden="true" />دفعوا <b>{fmt(paidCount)}</b></span>
                <span><i className="dash-key unpaid" aria-hidden="true" />لم يدفعوا <b>{fmt(unpaidCount)}</b></span>
              </div>
            </div>
          </div>
          <div className="dash-card">
            <div className="dash-card-head">نظرة سريعة</div>
            <div className="dash-stats">
              <div><b>{fmt(d.people.activeStudents)}</b><span>{arWord(d.people.activeStudents, WORD_STUDENT)}</span></div>
              <div><b>{fmt(d.people.teachers)}</b><span>{arWord(d.people.teachers, WORD_TEACHER)}</span></div>
              <div><b>{fmt(d.people.unassignedStudents)}</b><span>بدون معلم</span></div>
              <div><b>{fmt(d.classes.upcomingCount)}</b><span>حصص في الأيام القادمة</span></div>
            </div>
          </div>
        </aside>
      </div>

      {review && <PaymentReview sub={review} onClose={() => dashBack({ review: null })} onReview={onReview} />}
      {editSession && <SessionEdit session={editSession} onClose={() => dashBack({ editSession: null })} onSaved={load} />}
    </div>
  );
}

export default function Admin() {
  const [pendingCount, setPendingCount] = useState(0);
  const [resetCount, setResetCount] = useState(0);
  useEffect(dashHook, []);
  const loadPending = useCallback(() => {
    api('/api/users?approval=pending').then((d) => setPendingCount(d.users.length)).catch(() => {});
  }, []);
  useEffect(() => {
    loadPending();
    api('/api/password-resets').then((d) => setResetCount(d.requests.length)).catch(() => {});
  }, [loadPending]);
  // The tab bar owns which screen is open, so it is also what keeps the dashboard's history
  // entry honest: any tab other than «المستخدمون» means the entry belongs to الرئيسية.
  useEffect(() => {
    const settle = (e) => dashTab(sameTab(String(e.detail || ''), 'المستخدمون') ? 'users' : 'home');
    window.addEventListener('qa:tab-settled', settle);
    return () => window.removeEventListener('qa:tab-settled', settle);
  }, []);
  return (
    <Tabs tabs={[
      { label: 'الرئيسية', content: <Dashboard /> },
      { label: pendingCount ? `الطلبات (${pendingCount})` : 'الطلبات', content: <Registrations onChange={setPendingCount} /> },
      { label: resetCount ? `كلمات السر (${resetCount})` : 'كلمات السر', content: <PasswordResets onChange={setResetCount} /> },
      { label: 'المدفوعات', content: <Payments /> },
      { label: 'المستخدمون', content: <Users onPending={loadPending} /> },
      { label: 'المعلمون', content: <TeachersList /> },
      { label: 'الحصص', content: <Sessions /> },
      { label: 'تذكيرات', content: <Reminders /> },
      { label: 'التقارير', content: <><ParentReports /><Report fixedStudentId={null} /></> },
      { label: 'الإشعارات', content: <NotifyCard /> },
      { label: 'حسابي', content: <Account /> },
    ]} />
  );
}
