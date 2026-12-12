import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Skeleton } from './Loading';
import { askConfirm } from './Confirm';
import { toast } from './Toast';
import { fmtDateTime } from '../helpers';

const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };

// "I forgot my password" requests. The admin issues a temporary password and reads it
// once here, then sends it himself on WhatsApp. Nothing is mailed or texted.
export default function PasswordResets({ onChange }) {
  const [list, setList] = useState([]);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState('');
  const [issued, setIssued] = useState(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    api('/api/password-resets')
      .then((d) => {
        setList(d.requests);
        setLoaded(true);
        onChange?.(d.requests.length);
      })
      .catch((e) => setError(e.message));
  }, [onChange]);

  useEffect(load, [load]);

  // The tab used to show whatever was there when it mounted. A request that arrives while
  // the admin is looking at the page now shows up on its own.
  useEffect(() => {
    const t = setInterval(load, 20000);
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);

  async function approve(row) {
    setError('');
    setBusy(row._id);
    try {
      const d = await api(`/api/password-resets/${row._id}/approve`, { method: 'POST' });
      setIssued(d);
      setCopied(false);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function dismiss(row) {
    if (!(await askConfirm({ message: `تجاهل طلب ${row.user.name}؟`, danger: true }))) return;
    setBusy(row._id);
    try {
      await api(`/api/password-resets/${row._id}/dismiss`, { method: 'POST' });
      toast('تم تجاهل الطلب.');
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    } finally {
      setBusy('');
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(issued.tempPassword);
      setCopied(true);
    } catch (e) {
      setError('منع المتصفح النسخ. انسخ الكلمة يدويًا.');
    }
  }

  return (
    <div>
      <h3>كلمات السر</h3>
      <p className="muted">
        يظهر هنا كل من نسي كلمة المرور. اضغط «كلمة مرور مؤقتة» وأرسل الكلمة له على واتساب، وسيُطلب منه تغييرها عند أول دخول.
      </p>
      {error && <div className="error">{error}</div>}

      {issued && (
        <div className="card row-card" data-testid="temp-password">
          <div className="row-main">
            <strong>كلمة المرور المؤقتة لـ {issued.name}</strong>
            <span className="temp-pass" dir="ltr">{issued.tempPassword}</span>
            <span className="muted">
              لن تظهر هذه الكلمة مرة أخرى. أرسلها له على واتساب
              {issued.phone ? ` (${issued.phone})` : ''}، وسيُطلب منه تغييرها عند أول دخول.
            </span>
          </div>
          <div className="row-side">
            <button className="btn small" onClick={copy}>{copied ? 'تم النسخ' : 'نسخ'}</button>
            <button className="btn small" onClick={() => setIssued(null)}>تم</button>
          </div>
        </div>
      )}

      {!loaded && <Skeleton variant="list" rows={3} />}
      {loaded && list.length === 0 && <p className="muted">لا توجد طلبات كلمة مرور الآن.</p>}

      <div className="list">
        {list.map((r) => (
          <div className="card row-card" key={r._id}>
            <div className="row-main">
              <strong>{r.user.name} <span className="badge scheduled">{roleAr[r.user.role] || r.user.role}</span></strong>
              <span className="muted" dir="ltr">{r.user.email}{r.user.phone ? ` - ${r.user.phone}` : ''}</span>
              <span className="muted">طلب: {fmtDateTime(r.createdAt)}</span>
            </div>
            <div className="row-side">
              <button className="btn small primary" disabled={busy === r._id} onClick={() => approve(r)}>
                {busy === r._id ? 'لحظة...' : 'كلمة مرور مؤقتة'}
              </button>
              <button className="btn small" disabled={busy === r._id} onClick={() => dismiss(r)}>تجاهل</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
