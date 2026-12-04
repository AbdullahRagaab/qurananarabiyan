import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="card auth-card" onSubmit={submit}>
        <h1>أكاديمية القرآن</h1>
        <p className="muted">سجّل الدخول لحسابك</p>
        <label>الإيميل
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" />
        </label>
        <label>كلمة السر
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'لحظة...' : 'دخول'}</button>
        <p className="muted">مفيش تسجيل ذاتي: الحسابات بتتعمل من الإدارة. لو معاكش حساب كلّم الأكاديمية.</p>
      </form>
    </div>
  );
}
