import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { arCount, fmtDate, fmtTime } from '../helpers';

// The countdown next to a session, in MSA and with the right noun form for the number.
function gapText(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const parts = [];
  if (h > 0) parts.push(arCount(h, ['ساعة', 'ساعتين', 'ساعات', 'ساعة']));
  if (m > 0) parts.push(arCount(m, ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة']));
  return `بعد ${parts.join(' و')}`;
}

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
        `تم إرسال ${d.sent} تذكير. تم فحص ${d.checked} حصة، وتم تخطي ${d.skipped} تذكير أُرسل سابقًا.`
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
          يُرسَل التذكير تلقائيًا لكل طالب في الحصة قبل بدايتها بـ {windowHours} ساعة، كإشعار على هاتف الطالب.
          الإشعارات على الهاتف فقط، ولا يوجد بريد إلكتروني.
        </p>
        <button className="btn primary" onClick={runNow} disabled={busy}>
          {busy ? 'جارٍ الإرسال...' : 'إرسال التذكيرات الآن'}
        </button>
      </div>
      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      {!sessions.length ? (
        <p className="muted">لا توجد حصص في الفترة القادمة.</p>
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
                  أُرسل: إشعارات هاتف {s.reminders?.push || 0}
                </span>
              </div>
              <div className="row-side">
                <span className={`badge ${s.minutesUntil <= 60 ? 'pending' : 'scheduled'}`}>
                  {s.minutesUntil < 0 ? 'بدأت' : gapText(s.minutesUntil)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
