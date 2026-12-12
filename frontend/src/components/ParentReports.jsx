import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { currentMonth, fmtMonth } from '../helpers';
import { Skeleton } from './Loading';

// Monthly report for parents: one ready message per student and a one-tap
// WhatsApp link. Nothing is sent from here; the admin taps send himself.
export default function ParentReports() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // student id whose phone is being edited
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const d = await api(`/api/reports/parent-overview?month=${month}`);
      setRows(d.students);
    } catch (e) {
      setError(e.message);
      setRows([]);
    } finally {
      setBusy(false);
    }
  }, [month]);

  useEffect(() => { load(); }, [load]);

  function waLink(row) {
    return `https://wa.me/${row.waPhone}?text=${encodeURIComponent(row.text)}`;
  }

  async function copy(row) {
    setMsg('');
    try {
      await navigator.clipboard.writeText(row.text);
      setMsg(`تم نسخ تقرير ${row.name}`);
    } catch (e) {
      setError('المتصفح منع النسخ، افتح واتساب وانسخ النص من هناك');
    }
  }

  async function savePhone(row) {
    setError('');
    setMsg('');
    try {
      await api(`/api/users/${row._id}`, { method: 'PATCH', body: { guardianPhone: draft.trim() } });
      setEditing(null);
      setMsg('تم حفظ رقم ولي الأمر');
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  // Preview the first student who has a guardian number, else the first row.
  const previewRow = rows.find((r) => r.waPhone) || rows[0];

  return (
    <div className="card" data-testid="parent-reports">
      <h3>تقرير لولي الأمر</h3>
      <p className="muted">
        اختر الشهر، وبعدين اضغط "واتساب" جنب أي طالب. الرسالة بتفتح جاهزة في واتساب وأنت اللي بتبعت.
      </p>
      <label>الشهر
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      </label>
      {error && <div className="error">{error}</div>}
      {msg && <div className="success">{msg}</div>}
      {busy && <Skeleton variant="list" rows={4} />}

      {!busy && rows.length === 0 && <p className="muted">لا يوجد طلاب.</p>}

      <div className="list">
        {rows.map((r) => (
          <div className="card row-card" key={r._id} data-student={r.name}>
            <div className="row-main">
              <strong>{r.name}</strong>
              <span className="muted">
                حضر {r.stats.attended} من {r.stats.sessionsTotal} حصة
                {r.stats.absences ? ` - غاب عن ${r.stats.absences}` : ''}
                {r.stats.averageGrade != null ? ` - تقييم ${r.stats.averageGrade}/10` : ''}
                {r.subscription
                  ? ` - ${r.subscription.status === 'confirmed' ? 'مدفوع' : r.subscription.status === 'pending' ? 'تحت المراجعة' : 'غير مدفوع'}`
                  : ' - الاشتراك مش مسجل'}
              </span>
              {editing === r._id ? (
                <div className="row-edit">
                  <input dir="ltr" placeholder="01xxxxxxxxx" value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <button className="btn small primary" onClick={() => savePhone(r)}>حفظ</button>
                  <button className="btn small" onClick={() => setEditing(null)}>إلغاء</button>
                </div>
              ) : r.waPhone ? (
                <span className="muted" dir="ltr">
                  ولي الأمر: +{r.waPhone}
                  <button
                    className="btn small linkish"
                    onClick={() => { setEditing(r._id); setDraft(r.guardianPhone || ''); }}
                  >
                    تعديل
                  </button>
                </span>
              ) : (
                <span className="muted warn-line">
                  مفيش رقم ولي أمر محفوظ - ضيفه الأول عشان تقدر تبعت
                  <button
                    className="btn small linkish"
                    onClick={() => { setEditing(r._id); setDraft(r.guardianPhone || ''); }}
                  >
                    ضيف رقم
                  </button>
                </span>
              )}
            </div>
            <div className="row-side">
              {r.waPhone ? (
                <>
                  <span className="muted small" dir="ltr">هيتبعت على +{r.waPhone}</span>
                  <a className="btn small primary" href={waLink(r)} target="_blank" rel="noreferrer">واتساب</a>
                </>
              ) : (
                <span className="btn small disabled" aria-disabled="true" data-testid="wa-disabled">واتساب</span>
              )}
              <button className="btn small" onClick={() => copy(r)}>نسخ النص</button>
            </div>
          </div>
        ))}
      </div>

      {previewRow && (
        <details className="parent-preview">
          <summary>
            معاينة رسالة {previewRow.name}
            {previewRow.waPhone ? ` - هتتبعت على +${previewRow.waPhone}` : ' - مفيش رقم ولي أمر، مش هتتبعت'}
          </summary>
          <pre>{previewRow.text}</pre>
        </details>
      )}
      <p className="muted small">شهر {fmtMonth(month)}</p>
    </div>
  );
}
