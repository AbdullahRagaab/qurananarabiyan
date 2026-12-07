import { useState } from 'react';
import { api } from '../api';
import { DateFields, TimeFields } from './DateTimeFields';

// Fix a class after it was created (wrong time, wrong Meet link, title).
export default function SessionEdit({ session, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: session.title || '',
    date: session.date || '',
    time: session.time || '',
    durationMin: session.durationMin || 60,
    meetingLink: session.meetingLink || '',
    notes: session.notes || '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api(`/api/sessions/${session._id}`, {
        method: 'PATCH',
        body: { ...form, durationMin: Number(form.durationMin) || 60 },
      });
      onSaved && onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <strong>تعديل الحصة</strong>
          <button type="button" className="btn small" onClick={onClose}>إغلاق</button>
        </div>
        <div className="grid2">
          <label>عنوان الحصة
            <input value={form.title} onChange={set('title')} required />
          </label>
          <label>التاريخ
            <DateFields value={form.date} onChange={(v) => setForm({ ...form, date: v })} required />
          </label>
          <label>الوقت
            <TimeFields value={form.time} onChange={(v) => setForm({ ...form, time: v })} required />
          </label>
          <label>المدة (دقيقة)
            <input type="number" min="15" step="15" value={form.durationMin} onChange={set('durationMin')} />
          </label>
        </div>
        <label>رابط الحصة (جوجل ميت)
          <input value={form.meetingLink} onChange={set('meetingLink')} dir="ltr" placeholder="https://meet.google.com/xxx-xxxx-xxx" />
        </label>
        <label>ملاحظات
          <input value={form.notes} onChange={set('notes')} />
        </label>
        {error && <div className="error">{error}</div>}
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'حفظ التعديل'}</button>
          <button type="button" className="btn ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}
