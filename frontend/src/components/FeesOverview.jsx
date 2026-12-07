import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { arDigits, currentMonth, fmtDateTime, fmtMonth, methodAr } from '../helpers';

const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');

function monthOptions() {
  const out = [];
  const d = new Date();
  for (let i = 3; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

// Who paid this month, whose transfer is waiting for review, and who has not paid yet,
// with a reminder button for the late payers.
export default function FeesOverview({ onChanged }) {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/api/subscriptions/overview?month=${month}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [month]);
  useEffect(load, [load]);

  async function remind(studentId) {
    setBusy(studentId || 'all');
    setError('');
    setMsg('');
    try {
      const body = studentId ? { studentId, month } : { all: true, month };
      const d = await api('/api/subscriptions/remind', { method: 'POST', body });
      setMsg(
        d.sent
          ? `تم إرسال التذكير إلى ${d.sent} طالب.`
          : 'تم تسجيل التذكير، لكن لم يصل لأي جهاز (الطالب لم يفعّل الإشعارات).'
      );
      load();
      if (onChanged) onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  if (!data) return error ? <div className="error">{error}</div> : null;
  const { paid, pending, unpaid, totals } = data;

  return (
    <div className="card" data-testid="fees-overview">
      <h3>اشتراكات الشهر</h3>
      <div className="chips months">
        {monthOptions().map((m) => (
          <button key={m} className={`chip ${month === m ? 'on' : ''}`} onClick={() => { setMonth(m); setMsg(''); }}>
            {fmtMonth(m)}
          </button>
        ))}
      </div>

      <div className="stats">
        <div className="stat"><b>{arDigits(totals.paid)}</b><span>دفعوا</span></div>
        <div className="stat"><b>{arDigits(totals.pending)}</b><span>تحت المراجعة</span></div>
        <div className="stat"><b style={totals.unpaid ? { color: 'var(--gold)' } : undefined}>{arDigits(totals.unpaid)}</b><span>لم يدفعوا</span></div>
      </div>
      <p className="muted">
        المحصّل {fmt(totals.revenue)} جنيه
        {totals.expected != null ? ` من ${fmt(totals.expected)} جنيه متوقعة` : ''}
      </p>

      {error && <div className="error">{error}</div>}
      {msg && <div className="success">{msg}</div>}

      <div className="fees-head">
        <b>لم يدفعوا ({unpaid.length})</b>
        {unpaid.length > 0 && (
          <button className="btn small primary" disabled={busy === 'all'} onClick={() => remind(null)}>
            {busy === 'all' ? 'جارٍ الإرسال...' : 'تذكير كل المتأخرين'}
          </button>
        )}
      </div>
      {unpaid.length === 0 && <p className="muted">الجميع دفعوا هذا الشهر.</p>}
      <div className="list">
        {unpaid.map((u) => (
          <div className="card row-card" key={u._id} data-student={u.name}>
            <div className="row-main">
              <strong>{u.name}</strong>
              <span className="muted" dir="ltr">{u.phone || ''}</span>
              <span className="muted">
                {u.lastDeliveredAt
                  ? `آخر تذكير وصل إلى جهاز: ${fmtDateTime(u.lastDeliveredAt)}${u.reminders > 1 ? ` (وصل ${arDigits(u.reminders)} مرة)` : ''}`
                  : u.reminders
                    ? `وصل ${arDigits(u.reminders)} تذكير سابقًا، وآخر وقت إرسال مسجّل ${u.lastRemindedAt ? fmtDateTime(u.lastRemindedAt) : 'غير معروف'}، ووقت الوصول غير مؤكد`
                    : u.lastAttemptAt
                      ? `آخر محاولة إرسال ${fmtDateTime(u.lastAttemptAt)}، ولم يتأكد وصولها إلى أي جهاز`
                      : 'لم يُذكَّر بعد'}
              </span>
            </div>
            <div className="row-side">
              {u.rejected && <span className="badge rejected">التحويل مرفوض</span>}
              <button className="btn small" disabled={busy === u._id} onClick={() => remind(u._id)}>
                {busy === u._id ? '...' : 'تذكير'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {pending.length > 0 && (
        <>
          <div className="fees-head"><b>تحت المراجعة ({pending.length})</b></div>
          <div className="list">
            {pending.map((u) => (
              <div className="card row-card" key={u._id}>
                <div className="row-main">
                  <strong>{u.name}</strong>
                  <span className="muted">{fmt(u.amount)} جنيه - {methodAr[u.method] || u.method}</span>
                </div>
                <div className="row-side"><span className="badge pending">بانتظار المراجعة</span></div>
              </div>
            ))}
          </div>
        </>
      )}

      {paid.length > 0 && (
        <>
          <div className="fees-head"><b>دفعوا ({paid.length})</b></div>
          <div className="list">
            {paid.map((u) => (
              <div className="card row-card" key={u._id}>
                <div className="row-main"><strong>{u.name}</strong></div>
                <div className="row-side"><span className="badge confirmed">{fmt(u.amount)} جنيه</span></div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
