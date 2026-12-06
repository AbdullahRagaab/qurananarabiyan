import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../store';
import AuthShell from '../components/AuthShell';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  async function askReset() {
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
    setBusy(true);
    try {
      await login(email, password);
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
      <form className="card auth-card" onSubmit={submit}>
        <h1>أكاديمية القرآن</h1>
        <p className="muted">قرآناً عربياً - دخول الأكاديمية</p>
        <label>البريد الإلكتروني
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" />
        </label>
        <label>كلمة المرور
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" />
        </label>
        {error && <div className={pending ? 'info-note' : 'error'}>{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'لحظة من فضلك...' : 'دخول'}</button>
        {!forgot ? (
          <p className="muted">
            <button type="button" className="btn ghost small" onClick={() => { setForgot(true); setNote(''); }}>نسيت كلمة السر</button>
          </p>
        ) : (
          <div className="info-note forgot-box">
            <p className="muted">اكتب بريدك الإلكتروني أو رقم تليفونك، والإدارة هتوصل لك بكلمة مرور مؤقتة على واتساب.</p>
            <label>البريد أو رقم التليفون
              <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} dir="ltr" />
            </label>
            <button type="button" className="btn primary small" disabled={sending || !identifier.trim()} onClick={askReset}>
              {sending ? 'جارٍ الإرسال...' : 'اطلب كلمة مرور مؤقتة'}
            </button>
            {note && <p className="muted">{note}</p>}
            <button type="button" className="btn ghost small" onClick={() => { setForgot(false); setNote(''); }}>رجوع</button>
          </div>
        )}
        <p className="muted">طالب جديد؟ <Link to="/register">أنشئ حسابًا</Link> وانتظر موافقة الإدارة.</p>
        <p className="muted"><Link to="/">رجوع للصفحة الرئيسية</Link></p>
      </form>
    </AuthShell>
  );
}
