import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../store';
import Tabs from '../components/Tabs';
import SessionList from '../components/SessionList';
import Report from '../components/Report';
import { currentMonth, fmtDate, methodAr, progressTypeAr, subStatusAr } from '../helpers';

function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/sessions').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);
  if (error) return <div className="error">{error}</div>;
  return <SessionList sessions={sessions} />;
}

function Subscription() {
  const [config, setConfig] = useState({});
  const [subs, setSubs] = useState([]);
  const [form, setForm] = useState({ month: currentMonth(), plan: 'شهري', amount: '', method: 'vodafone_cash' });
  const [file, setFile] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    api('/api/subscriptions/mine').then((d) => setSubs(d.subscriptions)).catch(() => {});
  }
  useEffect(() => {
    api('/api/config').then(setConfig).catch(() => {});
    load();
  }, []);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  function onFile(e) {
    const f = e.target.files[0];
    setError('');
    if (!f) return setFile(null);
    if (!f.type.startsWith('image/')) return setError('اختار صورة السكرين شوت');
    if (f.size > 4 * 1024 * 1024) return setError('الصورة أكبر من 4 ميجا');
    const reader = new FileReader();
    reader.onload = () => setFile(reader.result);
    reader.readAsDataURL(f);
  }

  async function submit(e) {
    e.preventDefault();
    if (!file) return setError('ارفع سكرين شوت التحويل');
    setError('');
    setMsg('');
    setBusy(true);
    try {
      await api('/api/subscriptions', {
        method: 'POST',
        body: { ...form, amount: Number(form.amount), screenshot: file },
      });
      setMsg('اتبعتت للمراجعة. الإدارة هتأكد الاشتراك بعد ما تراجع التحويل.');
      setFile(null);
      setForm({ ...form, amount: '' });
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="card pay-info">
        <h3>طرق الدفع</h3>
        {config.vodafoneCashNumber && <p>فودافون كاش: <b dir="ltr">{config.vodafoneCashNumber}</b></p>}
        {config.instapayHandle && <p>انستاباي: <b dir="ltr">{config.instapayHandle}</b></p>}
        <p className="muted">حوّل المبلغ وارفع سكرين شوت التحويل هنا، والإدارة هتأكد اشتراكك.</p>
      </div>

      <form className="card form-card" onSubmit={submit}>
        <h3>اشتراك جديد</h3>
        <div className="grid2">
          <label>شهر الاشتراك
            <input type="month" value={form.month} onChange={set('month')} required />
          </label>
          <label>الباقة
            <input value={form.plan} onChange={set('plan')} />
          </label>
          <label>المبلغ (جنيه)
            <input type="number" min="1" value={form.amount} onChange={set('amount')} required />
          </label>
          <label>طريقة الدفع
            <select value={form.method} onChange={set('method')}>
              <option value="vodafone_cash">فودافون كاش</option>
              <option value="instapay">انستاباي</option>
            </select>
          </label>
        </div>
        <label>سكرين شوت التحويل
          <input type="file" accept="image/*" onChange={onFile} required={!file} />
        </label>
        {file && <img className="preview" src={file} alt="معاينة السكرين شوت" />}
        {error && <div className="error">{error}</div>}
        {msg && <div className="success">{msg}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'جاري الإرسال...' : 'إرسال للمراجعة'}</button>
      </form>

      <h3>اشتراكاتي</h3>
      {subs.length === 0 ? <p className="muted">لسه مفيش اشتراكات.</p> : (
        <div className="list">
          {subs.map((s) => (
            <div className="card row-card" key={s._id}>
              <div className="row-main">
                <strong>شهر {s.month} - {s.plan}</strong>
                <span className="muted">{s.amount} جنيه - {methodAr[s.method]}</span>
                {s.adminNote && <span className="muted">ملاحظة الإدارة: {s.adminNote}</span>}
              </div>
              <div className="row-side"><span className={`badge ${s.status}`}>{subStatusAr[s.status]}</span></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Progress() {
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/progress').then((d) => setEntries(d.progress)).catch((e) => setError(e.message));
  }, []);
  if (error) return <div className="error">{error}</div>;
  if (!entries.length) return <p className="muted">لسه مفيش متابعة مسجلة.</p>;
  return (
    <div className="list">
      {entries.map((p) => (
        <div className="card row-card" key={p._id}>
          <div className="row-main">
            <strong>{progressTypeAr[p.type]}{p.surah ? ` - سورة ${p.surah}` : ''}</strong>
            <span className="muted">{fmtDate(p.date)} - المعلم: {p.teacher?.name || '-'}</span>
            {p.fromAyah != null && <span className="muted">من آية {p.fromAyah} إلى {p.toAyah ?? ''}</span>}
            {p.notes && <span className="muted">{p.notes}</span>}
          </div>
          {p.grade != null && <div className="row-side"><span className="badge grade">{p.grade}/10</span></div>}
        </div>
      ))}
    </div>
  );
}

export default function Student() {
  const { user } = useAuth();
  return (
    <Tabs tabs={[
      { label: 'حصصي', content: <Sessions /> },
      { label: 'الاشتراك', content: <Subscription /> },
      { label: 'تقدمي', content: <Progress /> },
      { label: 'تقريري الشهري', content: <Report fixedStudentId={user.id || user._id} /> },
    ]} />
  );
}
