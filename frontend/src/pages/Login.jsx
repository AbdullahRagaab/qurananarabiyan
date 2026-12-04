import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../store';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);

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
    <div className="center-screen">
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
        <p className="muted">طالب جديد؟ <Link to="/register">أنشئ حسابًا</Link> وانتظر موافقة الإدارة.</p>
        <p className="muted"><Link to="/">رجوع للصفحة الرئيسية</Link></p>
      </form>
    </div>
  );
}
