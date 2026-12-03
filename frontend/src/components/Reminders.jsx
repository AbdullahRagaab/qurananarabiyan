import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { fmtDate, fmtTime } from '../helpers';

// Session reminders now go out by email + mobile push (WhatsApp is gone).
export default function Reminders() {
  const [sessions, setSessions] = useState([]);
  const [windowHours, setWindowHours] = useState(24);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api('/api/reminders/upcoming')
      .then((d) => {
        setSessions(d.sessions || []);
        setWindowHours(d.windowHours || 24);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function runNow() {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const d = await api('/api/reminders/run', { method: 'POST', body: {} });
      setMsg(
        `اتبعت ${d.sent} تذكير. اتفحص ${d.checked} حصة، واتخطى ${d.skipped} تذكير كان اتبعت قبل كده.`
      );
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="card">
        <h3>تذكيرات الحصص</h3>
        <p className="muted">
          التذكير بيتبعت تلقائي لكل طالب في الحصة قبل بدايتها بـ {windowHours} ساعة، عن طريق الإيميل وإشعار الموبايل.
          الواتساب اتشال خلاص.
        </p>
        <button className="btn primary" onClick={runNow} disabled={busy}>
          {busy ? 'جاري الإرسال...' : 'ابعت التذكيرات دلوقتي'}
        </button>
      </div>
      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      {!sessions.length ? (
        <p className="muted">مفيش حصص في النافذة الجاية.</p>
      ) : (
        <div className="list">
          {sessions.map((s) => (
            <div className="card row-card" key={s._id}>
              <div className="row-main">
                <strong>{s.title}</strong>
                <span className="muted">{fmtDate(s.date)} - {fmtTime(s.time)}</span>
                <span className="muted">
                  {s.students?.length ? `الطلاب: ${s.students.map((st) => st.name).join('، ')}` : 'لكل الطلاب'}
                </span>
                <span className="muted">
                  اتبعت: إيميل {s.reminders?.email || 0} - موبايل {s.reminders?.push || 0}
                </span>
              </div>
              <div className="row-side">
                <span className={`badge ${s.minutesUntil <= 60 ? 'pending' : 'scheduled'}`}>
                  {s.minutesUntil < 0 ? 'بدأت' : s.minutesUntil < 60 ? `بعد ${s.minutesUntil} دقيقة` : `بعد ${Math.round(s.minutesUntil / 60)} ساعة`}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
