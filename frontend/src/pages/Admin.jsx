import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import Tabs from '../components/Tabs';
import SessionList from '../components/SessionList';
import SessionForm from '../components/SessionForm';
import Reminders from '../components/Reminders';
import Report from '../components/Report';
import PaymentReview from '../components/PaymentReview';
import NotifyCard from '../components/NotifyCard';
import { fmtDateTime, methodAr, subStatusAr } from '../helpers';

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
      setMsg('الأسعار اتحفظت.');
      onSaved && onSaved(d.planPrices);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="card">
      <h3>أسعار الباقات</h3>
      <p className="muted">الأدمن بيقارن بيها مبلغ التحويل، ولو مش مطابق بيظهر تنبيه في نافذة المراجعة.</p>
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

function Payments() {
  const [subs, setSubs] = useState([]);
  const [prices, setPrices] = useState({});
  const [filter, setFilter] = useState('pending');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [review, setReview] = useState(null);
  const [showPrices, setShowPrices] = useState(false);

  const load = useCallback(() => {
    const q = filter ? `?status=${filter}` : '';
    api(`/api/subscriptions${q}`)
      .then((d) => {
        setSubs(d.subscriptions);
        setPrices(d.planPrices || {});
      })
      .catch((e) => setError(e.message));
  }, [filter]);
  useEffect(load, [load]);

  async function onReview(sub, status, adminNote) {
    setError('');
    setMsg('');
    try {
      await api(`/api/subscriptions/${sub._id}`, { method: 'PATCH', body: { status, adminNote } });
      setMsg(status === 'confirmed' ? 'تم تأكيد الاشتراك، والطالب وصله إشعار.' : 'تم رفض الاشتراك، والطالب وصله إشعار.');
      setReview(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <div className="chips">
        {[['pending', 'قيد المراجعة'], ['confirmed', 'مؤكد'], ['rejected', 'مرفوض'], ['', 'الكل']].map(([v, l]) => (
          <button key={v} className={`chip ${filter === v ? 'on' : ''}`} onClick={() => setFilter(v)}>{l}</button>
        ))}
        <button className="chip" onClick={() => setShowPrices(!showPrices)}>{showPrices ? 'إخفاء الأسعار' : 'أسعار الباقات'}</button>
      </div>
      {showPrices && <PlanPrices prices={prices} onSaved={(p) => { setPrices(p); load(); }} />}
      {error && <div className="error">{error}</div>}
      {msg && <div className="success">{msg}</div>}
      {!subs.length && <p className="muted">مفيش اشتراكات هنا.</p>}
      <div className="list">
        {subs.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.student?.name || 'طالب'} - شهر {s.month}</strong>
              <span className="muted">{s.amount} جنيه - {methodAr[s.method]} - {s.plan}</span>
              <span className="muted" dir="ltr">{s.student?.phone || s.student?.email}</span>
              <span className="muted">{s.createdAt ? fmtDateTime(s.createdAt) : ''}</span>
              {s.amountMatches === false && <span className="badge rejected">المبلغ مش مطابق</span>}
              <span className={`badge ${s.status}`}>{subStatusAr[s.status]}</span>
            </div>
            <div className="row-side">
              <button className="btn small primary" onClick={() => setReview(s)}>مراجعة</button>
            </div>
          </div>
        ))}
      </div>
      {review && <PaymentReview sub={review} onClose={() => setReview(null)} onReview={onReview} />}
    </div>
  );
}

function Users() {
  const [users, setUsers] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role: 'teacher', teacherId: '' });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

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
      setForm({ name: '', email: '', password: '', phone: '', role: 'teacher', teacherId: '' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleActive(u) {
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { active: !u.active } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(u) {
    if (!window.confirm(`متأكد إنك عايز تمسح ${u.name}؟`)) return;
    try {
      await api(`/api/users/${u._id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function assignTeacher(u, teacherId) {
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { teacherId } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };

  return (
    <div>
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
          <label>الإيميل
            <input type="email" value={form.email} onChange={set('email')} required dir="ltr" />
          </label>
          <label>كلمة السر
            <input value={form.password} onChange={set('password')} required minLength={6} dir="ltr" />
          </label>
          <label>رقم الواتساب
            <input value={form.phone} onChange={set('phone')} dir="ltr" />
          </label>
          {form.role === 'student' && (
            <label>المعلم المسؤول
              <select value={form.teacherId} onChange={set('teacherId')}>
                <option value="">من غير</option>
                {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {error && <div className="error">{error}</div>}
        {msg && <div className="success">{msg}</div>}
        <button className="btn primary">إنشاء</button>
      </form>

      <h3>المستخدمون</h3>
      <div className="list">
        {users.map((u) => (
          <div className="card row-card" key={u._id}>
            <div className="row-main">
              <strong>{u.name} <span className="badge role">{roleAr[u.role]}</span></strong>
              <span className="muted" dir="ltr">{u.email}{u.phone ? ` - ${u.phone}` : ''}</span>
              {u.role === 'student' && (
                <label className="inline">المعلم:
                  <select value={u.teacher?._id || u.teacher || ''} onChange={(e) => assignTeacher(u, e.target.value)}>
                    <option value="">من غير</option>
                    {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                  </select>
                </label>
              )}
            </div>
            <div className="row-side">
              {u.role !== 'admin' && (
                <>
                  <button className="btn small" onClick={() => toggleActive(u)}>{u.active ? 'إيقاف' : 'تفعيل'}</button>
                  <button className="btn small danger" onClick={() => remove(u)}>مسح</button>
                </>
              )}
              {!u.active && <span className="badge cancelled">موقوف</span>}
              {u.approval === 'pending' && <span className="badge scheduled">مستني موافقة</span>}
              {u.approval === 'rejected' && <span className="badge cancelled">مرفوض</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/api/sessions').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function remove(id) {
    if (!window.confirm('متأكد إنك عايز تمسح الحصة؟')) return;
    try {
      await api(`/api/sessions/${id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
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
      <SessionList sessions={sessions} actions={(s) => (
        <>
          {s.status === 'scheduled' && <button className="btn small" onClick={() => setStatus(s._id, 'done')}>تمت</button>}
          {s.status === 'scheduled' && <button className="btn small" onClick={() => setStatus(s._id, 'cancelled')}>إلغاء</button>}
          <button className="btn small danger" onClick={() => remove(s._id)}>مسح</button>
        </>
      )} />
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
    if (approval === 'rejected' && !window.confirm(`رفض طلب ${u.name}؟`)) return;
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { approval } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h3>طلبات التسجيل</h3>
      {error && <div className="error">{error}</div>}
      {loaded && list.length === 0 && <p className="muted">مفيش طلبات مستنية.</p>}
      <div className="list">
        {list.map((u) => (
          <div className="card row-card" key={u._id}>
            <div className="row-main">
              <strong>{u.name} <span className="badge scheduled">مستني موافقة</span></strong>
              <span className="muted" dir="ltr">{u.email}{u.phone ? ` - ${u.phone}` : ''}</span>
              <span>السن: {u.age || '-'} | المستوى: {levelAr[u.quranLevel] || '-'}</span>
              <span>عرف الأكاديمية من: {u.heardFrom || '-'}</span>
              {u.regNotes && <span className="muted">ملاحظات: {u.regNotes}</span>}
              <span className="muted">سجّل: {new Date(u.createdAt).toLocaleString('ar-EG')}</span>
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

function Stat({ label, value, tone }) {
  return (
    <div className="stat" style={tone ? { borderColor: tone } : undefined}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Dashboard() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/dashboard').then(setD).catch((e) => setError(e.message));
  }, []);
  if (error) return <div className="error">{error}</div>;
  if (!d) return <p className="muted">جاري التحميل...</p>;
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  return (
    <div>
      <h3>نظرة عامة - شهر {d.month}</h3>
      <div className="stats">
        <Stat label="طلبات تسجيل مستنية" value={d.requests.pending} tone={d.requests.pending ? '#d97706' : undefined} />
        <Stat label="مدفوعات تحت المراجعة" value={d.money.pendingPayments} tone={d.money.pendingPayments ? '#d97706' : undefined} />
        <Stat label="طلاب (مفعّلين)" value={d.people.activeStudents} />
        <Stat label="معلمين" value={d.people.teachers} />
        <Stat label="طلاب من غير معلم" value={d.people.unassignedStudents} />
      </div>
      <div className="stats">
        <Stat label="إيراد الشهر (مؤكد)" value={fmt(d.money.revenueThisMonth)} />
        <Stat label="طلاب دافعين الشهر ده" value={d.money.paidStudents} />
        <Stat label="طلاب لسه ما دفعوش" value={d.money.unpaidStudents} />
      </div>
      <div className="stats">
        <Stat label="حصص النهارده" value={d.classes.today} />
        <Stat label="حصص جاية" value={d.classes.scheduled} />
        <Stat label="حصص تمت" value={d.classes.done} />
        <Stat label="حصص ملغية" value={d.classes.cancelled} />
      </div>

      <h3>حصص الأسبوع الجاي</h3>
      {d.classes.upcoming.length === 0 && <p className="muted">مفيش حصص في الأسبوع الجاي.</p>}
      <div className="list">
        {d.classes.upcoming.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.title}</strong>
              <span className="muted">{s.date} - {s.time} | المعلم: {s.teacher || '-'} | طلاب: {s.students}</span>
            </div>
            <div className="row-side">{!s.hasMeet && <span className="badge cancelled">من غير لينك ميت</span>}</div>
          </div>
        ))}
      </div>

      <h3>طلبات تسجيل جديدة</h3>
      {d.requests.latest.length === 0 && <p className="muted">مفيش طلبات.</p>}
      <div className="list">
        {d.requests.latest.map((u) => (
          <div className="card row-card" key={u._id}>
            <div className="row-main">
              <strong>{u.name}</strong>
              <span className="muted">سن {u.age || '-'} | {levelAr[u.quranLevel] || '-'} | {u.phone || '-'}</span>
            </div>
            <div className="row-side"><span className="badge scheduled">مستني موافقة</span></div>
          </div>
        ))}
      </div>

      <h3>مدفوعات تحت المراجعة</h3>
      {d.money.latestPending.length === 0 && <p className="muted">مفيش مدفوعات مستنية.</p>}
      <div className="list">
        {d.money.latestPending.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.student?.name || '-'}</strong>
              <span className="muted">شهر {s.month} | {fmt(s.amount)} | {s.method === 'instapay' ? 'إنستاباي' : 'فودافون كاش'}</span>
            </div>
            <div className="row-side"><span className="badge pending">مستني مراجعة</span></div>
          </div>
        ))}
      </div>

      <h3>طلاب ما دفعوش الشهر ده</h3>
      {d.money.unpaidList.length === 0 && <p className="muted">الكل دافع.</p>}
      <div className="list">
        {d.money.unpaidList.map((u) => (
          <div className="card row-card" key={u._id}>
            <div className="row-main"><strong>{u.name}</strong><span className="muted" dir="ltr">{u.phone || ''}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Admin() {
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => {
    api('/api/users?approval=pending').then((d) => setPendingCount(d.users.length)).catch(() => {});
  }, []);
  return (
    <Tabs tabs={[
      { label: 'الرئيسية', content: <Dashboard /> },
      { label: pendingCount ? `طلبات التسجيل (${pendingCount})` : 'طلبات التسجيل', content: <Registrations onChange={setPendingCount} /> },
      { label: 'المدفوعات', content: <Payments /> },
      { label: 'المستخدمون', content: <Users /> },
      { label: 'الحصص', content: <Sessions /> },
      { label: 'تذكيرات', content: <Reminders /> },
      { label: 'التقارير', content: <Report fixedStudentId={null} /> },
      { label: 'الإشعارات', content: <NotifyCard /> },
    ]} />
  );
}
