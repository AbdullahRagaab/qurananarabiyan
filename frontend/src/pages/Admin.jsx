import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import Tabs from '../components/Tabs';
import PasswordResets from '../components/PasswordResets';
import SessionList from '../components/SessionList';
import SessionForm from '../components/SessionForm';
import SessionEdit from '../components/SessionEdit';
import Reminders from '../components/Reminders';
import Report from '../components/Report';
import ParentReports from '../components/ParentReports';
import PaymentReview from '../components/PaymentReview';
import FeesOverview from '../components/FeesOverview';
import NotifyCard from '../components/NotifyCard';
import PhotoCrop from '../components/PhotoCrop';
import Account from '../components/Account';
import { TeachersList } from './Teachers';
import { arDigits, fmtDate, fmtDateTime, fmtMonth, fmtTime, methodAr, subStatusAr } from '../helpers';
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
      onSaved && onSaved(d.planPrices);
    } catch (e) {
      setError(e.message);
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

  async function onDelete(sub) {
    const who = sub.student?.name || sub.studentName || 'طالب محذوف';
    if (!window.confirm(`حذف دفعة ${who} لشهر ${fmtMonth(sub.month)}؟ لا يمكن التراجع.`)) return;
    setError('');
    setMsg('');
    try {
      await api(`/api/subscriptions/${sub._id}`, { method: 'DELETE' });
      setMsg('تم حذف الدفعة.');
      load();
    } catch (e) {
      setError(e.message);
    }
  }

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
      <FeesOverview onChanged={load} />
      <div className="chips">
        {[['pending', 'قيد المراجعة'], ['confirmed', 'مؤكد'], ['rejected', 'مرفوض'], ['', 'الكل']].map(([v, l]) => (
          <button key={v} className={`chip ${filter === v ? 'on' : ''}`} onClick={() => setFilter(v)}>{l}</button>
        ))}
        <button className="chip" onClick={() => setShowPrices(!showPrices)}>{showPrices ? 'إخفاء الأسعار' : 'أسعار الباقات'}</button>
      </div>
      {showPrices && <PlanPrices prices={prices} onSaved={(p) => { setPrices(p); load(); }} />}
      {error && <div className="error">{error}</div>}
      {msg && <div className="success">{msg}</div>}
      {!subs.length && <p className="muted">لا توجد اشتراكات هنا.</p>}
      <div className="list">
        {subs.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.student?.name || s.studentName || 'طالب محذوف'} - شهر {fmtMonth(s.month)}</strong>
              <span className="muted">{s.amount} جنيه - {methodAr[s.method]} - {s.plan}</span>
              <span className="muted" dir="ltr">{s.student?.phone || s.student?.email}</span>
              <span className="muted">{s.createdAt ? fmtDateTime(s.createdAt) : ''}</span>
              {s.amountMatches === false && <span className="badge rejected">المبلغ غير مطابق</span>}
              <span className={`badge ${s.status}`}>{subStatusAr[s.status]}</span>
            </div>
            <div className="row-side">
              <button className="btn small primary" onClick={() => setReview(s)}>مراجعة</button>
              <button className="btn small danger" onClick={() => onDelete(s)}>حذف</button>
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
    if (!window.confirm(`هل تريد حذف ${u.name}؟`)) return;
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

  async function saveIdentity(u) {
    setError('');
    setMsg('');
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { name: nameDraft.trim(), phone: phoneDraft.trim() } });
      setMsg('تم تحديث الاسم والهاتف.');
      setIdEdit(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveBio(u) {
    setError('');
    setPBusy(true);
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { bio: bioDraft.trim() } });
      setProfileEdit(null);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setPBusy(false);
    }
  }

  async function savePhoto(u, dataUrl) {
    setError('');
    setPBusy(true);
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { photo: dataUrl } });
      setCropUser(null);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setPBusy(false);
    }
  }

  async function clearPhoto(u) {
    setError('');
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { photo: '' } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };
  const [showNew, setShowNew] = useState(false);

  return (
    <div>
      {!showNew && (
        <button type="button" className="btn primary" onClick={() => setShowNew(true)}>+ حساب جديد</button>
      )}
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

      <h3>المستخدمون</h3>
      <div className="filter-bar">
        <input className="quran-search" placeholder="ابحث بالاسم أو البريد أو الهاتف" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {[['', 'الكل'], ['student', 'الطلاب'], ['teacher', 'المعلمون'], ['admin', 'الإدارة']].map(([v, l]) => (
            <button key={v} type="button" className={`chip ${roleF === v ? 'on' : ''}`} onClick={() => setRoleF(v)}>
              {l} ({v ? users.filter((u) => u.role === v).length : users.length})
            </button>
          ))}
        </div>
        <div className="chips">
          {[['', 'كل الحالات'], ['active', 'نشط'], ['suspended', 'موقوف'], ['pending', 'بانتظار الموافقة']].map(([v, l]) => (
            <button key={v} type="button" className={`chip ${statusF === v ? 'on' : ''}`} onClick={() => setStatusF(v)}>{l}</button>
          ))}
        </div>
      </div>
      {(() => {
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
            <p className="muted">{shown.length} من {users.length}</p>
            {shown.length === 0 && <p className="muted">لا توجد نتائج مطابقة.</p>}
            <div className="user-cards">
              {shown.map((u) => (
                <div className="card user-card" key={u._id}>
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
                  {u.role !== 'admin' && (
                    <div className="btn-row">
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
                      <button className="btn small" onClick={() => toggleActive(u)}>{u.active ? 'إيقاف' : 'تفعيل'}</button>
                      <button className="btn small danger" onClick={() => remove(u)}>حذف</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        );
      })()}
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

function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);

  const load = useCallback(() => {
    api('/api/sessions').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function remove(id) {
    if (!window.confirm('هل تريد حذف الحصة؟')) return;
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

function Stat({ label, value, tone }) {
  return (
    <div className="stat" style={tone ? { borderColor: tone } : undefined}>
      <b>{typeof value === 'number' ? arDigits(value) : value}</b>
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
  if (!d) return <Skeleton variant="cards" rows={6} />;
  const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');
  return (
    <div>
      <h3>نظرة عامة - شهر {fmtMonth(d.month)}</h3>
      <div className="stats">
        <Stat label="طلبات تسجيل بانتظار الموافقة" value={d.requests.pending} tone={d.requests.pending ? '#d97706' : undefined} />
        <Stat label="مدفوعات تحت المراجعة" value={d.money.pendingPayments} tone={d.money.pendingPayments ? '#d97706' : undefined} />
        <Stat label="الطلاب (المفعّلون)" value={d.people.activeStudents} />
        <Stat label="معلمين" value={d.people.teachers} />
        <Stat label="طلاب بدون معلم" value={d.people.unassignedStudents} />
      </div>
      <div className="stats">
        <Stat label="إيراد الشهر (مؤكد)" value={fmt(d.money.revenueThisMonth)} />
        <Stat label="طلاب دفعوا هذا الشهر" value={d.money.paidStudents} />
        <Stat label="طلاب لم يدفعوا بعد" value={d.money.unpaidStudents} />
      </div>
      <div className="stats">
        <Stat label="حصص اليوم" value={d.classes.today} />
        <Stat label="حصص قادمة" value={d.classes.scheduled} />
        <Stat label="حصص تمت" value={d.classes.done} />
        <Stat label="حصص ملغية" value={d.classes.cancelled} />
      </div>

      <h3>حصص الأسبوع القادم</h3>
      {d.classes.upcoming.length === 0 && <p className="muted">لا توجد حصص في الأسبوع القادم.</p>}
      <div className="list">
        {d.classes.upcoming.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.title}</strong>
              <span className="muted">{fmtDate(s.date)} - {fmtTime(s.time)} | المعلم: {s.teacher || '-'} | طلاب: {s.students}</span>
            </div>
            <div className="row-side">{!s.hasMeet && <span className="badge cancelled">بدون رابط ميت</span>}</div>
          </div>
        ))}
      </div>

      <h3>طلبات تسجيل جديدة</h3>
      {d.requests.latest.length === 0 && <p className="muted">لا توجد طلبات.</p>}
      <div className="list">
        {d.requests.latest.map((u) => (
          <div className="card row-card" key={u._id}>
            <div className="row-main">
              <strong>{u.name}</strong>
              <span className="muted">العمر {u.age || '-'} | {levelAr[u.quranLevel] || '-'} | {u.phone || '-'}</span>
            </div>
            <div className="row-side"><span className="badge scheduled">بانتظار الموافقة</span></div>
          </div>
        ))}
      </div>

      <h3>مدفوعات تحت المراجعة</h3>
      {d.money.latestPending.length === 0 && <p className="muted">لا توجد مدفوعات بانتظار المراجعة.</p>}
      <div className="list">
        {d.money.latestPending.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.student?.name || '-'}</strong>
              <span className="muted">شهر {fmtMonth(s.month)} | {fmt(s.amount)} | {s.method === 'instapay' ? 'إنستاباي' : 'فودافون كاش'}</span>
            </div>
            <div className="row-side"><span className="badge pending">بانتظار المراجعة</span></div>
          </div>
        ))}
      </div>

      <h3>طلاب لم يدفعوا هذا الشهر</h3>
      {d.money.unpaidList.length === 0 && <p className="muted">الجميع دفعوا.</p>}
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
  const [resetCount, setResetCount] = useState(0);
  useEffect(() => {
    api('/api/users?approval=pending').then((d) => setPendingCount(d.users.length)).catch(() => {});
    api('/api/password-resets').then((d) => setResetCount(d.requests.length)).catch(() => {});
  }, []);
  return (
    <Tabs tabs={[
      { label: 'الرئيسية', content: <Dashboard /> },
      { label: pendingCount ? `الطلبات (${pendingCount})` : 'الطلبات', content: <Registrations onChange={setPendingCount} /> },
      { label: resetCount ? `كلمات السر (${resetCount})` : 'كلمات السر', content: <PasswordResets onChange={setResetCount} /> },
      { label: 'المدفوعات', content: <Payments /> },
      { label: 'المستخدمون', content: <Users /> },
      { label: 'الحصص', content: <Sessions /> },
      { label: 'تذكيرات', content: <Reminders /> },
      { label: 'التقارير', content: <><ParentReports /><Report fixedStudentId={null} /></> },
      { label: 'الإشعارات', content: <NotifyCard /> },
      { label: 'حسابي', content: <Account /> },
      { label: 'المعلمون', content: <TeachersList /> },
    ]} />
  );
}
