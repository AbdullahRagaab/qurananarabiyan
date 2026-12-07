import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, clearSessionExpired, sessionExpired } from '../api';
import { useAuth } from '../store';
import AuthShell from '../components/AuthShell';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [expired, setExpired] = useState(
    () => new URLSearchParams(loc.search).get('expired') === '1' || sessionExpired()
  );

  useEffect(() => {
    if (expired) clearSessionExpired();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openForgot() {
    setForgot(true);
    setNote('');
    // Start from whatever they already typed in the login field.
    setIdentifier((v) => v || email.trim());
  }

  async function askReset() {
    if (!identifier.trim()) {
      setNote('اكتب البريد الإلكتروني أو رقم الهاتف أولًا، ثم اطلب كلمة المرور المؤقتة.');
      return;
    }
    setNote('');
    setSending(true);
    try {
      const d = await api('/api/auth/reset-request', { method: 'POST', body: { identifier } });
      setNote(d.message);
    } catch (err) {
      setNote(err.message);
    } finally {
      setSending(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setPending(false);
    if (!EMAIL_RE.test(email.trim())) {
      setError('أدخل بريدك الإلكتروني بشكل صحيح، مثل name@example.com');
      return;
    }
    if (!password) {
      setError('اكتب كلمة المرور');
      return;
    }
    setBusy(true);
    try {
      await login(email, password);
      setExpired(false);
      navigate('/home');
    } catch (err) {
      if (err.code === 'pending_approval') setPending(true);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="card auth-card auth-login" onSubmit={submit} noValidate>
        <h1>أكاديمية القرآن</h1>
        <p className="muted">قرآناً عربياً - دخول الأكاديمية</p>
        {expired && <div className="info-note">انتهت صلاحية الجلسة. سجّل الدخول مرة أخرى للمتابعة.</div>}
        <label>البريد الإلكتروني
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" autoComplete="email" inputMode="email" />
        </label>
        <label>كلمة المرور
          <span className="pw-field">
            <input
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              dir="ltr"
              autoComplete="current-password"
            />
            <button type="button" className="btn small pw-toggle" aria-pressed={showPw} onClick={() => setShowPw((v) => !v)}>
              {showPw ? 'إخفاء' : 'إظهار'}
            </button>
          </span>
        </label>
        {error && <div className={pending ? 'info-note' : 'error'}>{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'لحظة من فضلك...' : 'دخول'}</button>
        {!forgot ? (
          <p className="muted">
            <button type="button" className="btn ghost small" onClick={openForgot}>نسيت كلمة السر</button>
          </p>
        ) : (
          <div className="info-note forgot-box">
            <p className="muted">
              اكتب البريد الإلكتروني أو رقم الهاتف، وستصلك كلمة مرور مؤقتة من إدارة الأكاديمية على واتساب.
              ستُطلب منك كلمة مرور جديدة عند أول دخول.
            </p>
            <label>البريد الإلكتروني أو رقم الهاتف
              <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} dir="ltr" autoComplete="username" />
            </label>
            <button type="button" className="btn primary small" disabled={sending} onClick={askReset}>
              {sending ? 'جارٍ الإرسال...' : 'اطلب كلمة مرور مؤقتة'}
            </button>
            {note && <p className="muted">{note}</p>}
            <button type="button" className="btn small" onClick={() => { setForgot(false); setNote(''); }}>رجوع</button>
          </div>
        )}
        <p className="muted">طالب جديد؟ <Link to="/register">أنشئ حسابًا</Link> وانتظر موافقة الإدارة.</p>
        <p className="muted"><Link to="/">رجوع للصفحة الرئيسية</Link></p>
      </form>
    </AuthShell>
  );
}
