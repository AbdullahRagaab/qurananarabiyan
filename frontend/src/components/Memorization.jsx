import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { fmtDate } from '../helpers';

let surahCache = null;
export function useSurahs() {
  const [list, setList] = useState(surahCache || []);
  useEffect(() => {
    if (surahCache) return;
    fetch('/quran/surahs.json').then((r) => r.json()).then((d) => { surahCache = d; setList(d); }).catch(() => {});
  }, []);
  return list;
}

// Memorization and revision tracker for one student. Teachers edit; students see their own and can tap "revised".
export default function Memorization({ studentId, canEdit, onChanged }) {
  const surahs = useSurahs();
  const [data, setData] = useState({ items: [], reviewToday: [], summary: { memorized: 0, learning: 0, due: 0, overdue: 0 } });
  const [error, setError] = useState('');
  const [add, setAdd] = useState({ surah: '', status: 'memorized' });
  const q = canEdit ? `?studentId=${studentId}` : '';

  const load = useCallback(() => {
    api(`/api/memorization${q}`).then(setData).catch((e) => setError(e.message));
  }, [q]);
  useEffect(load, [load]);

  async function call(path, method, body) {
    setError('');
    try {
      await api(`/api/memorization/${path}`, { method, body: { ...body, ...(canEdit ? { studentId } : {}) } });
      load();
      if (onChanged) onChanged();
    } catch (e) {
      setError(e.message);
    }
  }

  const { items, summary } = data;
  const review = data.reviewToday || [];
  return (
    <div className="card" data-testid="memorization">
      <h3>الحفظ والمراجعة</h3>
      <div className="stats">
        <div className="stat"><b>{summary.memorized}</b><span>سورة محفوظة</span></div>
        <div className="stat"><b>{summary.learning}</b><span>قيد الحفظ</span></div>
        <div className="stat"><b style={summary.due ? { color: '#b45309' } : undefined}>{summary.due}</b><span>محتاجة مراجعة</span></div>
      </div>
      {error && <div className="error">{error}</div>}

      {review.length > 0 && (
        <div className="review-today" data-testid="review-today">
          <div className="review-head">
            <b>مراجعة اليوم</b>
            <span className="muted">{review.length} سورة تحتاج مراجعة</span>
          </div>
          {review.map((r) => (
            <div className="review-row" key={r.surah} data-surah={r.surah}>
              <span className="review-name">سورة {r.name}</span>
              {r.overdueDays > 0 && <span className="badge pending">متأخرة {r.overdueDays} يومًا</span>}
              <button className="btn small" onClick={() => call(`${r.surah}/revised`, 'POST', {})}>تمت مراجعتها</button>
            </div>
          ))}
        </div>
      )}

      {canEdit && (
        <div className="btn-row" style={{ margin: '8px 0' }}>
          <select value={add.surah} onChange={(e) => setAdd({ ...add, surah: e.target.value })}>
            <option value="">اختر سورة</option>
            {surahs.map((s) => <option key={s.i} value={s.i}>{s.i}. {s.name}</option>)}
          </select>
          <select value={add.status} onChange={(e) => setAdd({ ...add, status: e.target.value })}>
            <option value="memorized">محفوظة</option>
            <option value="learning">قيد الحفظ</option>
          </select>
          <button className="btn small primary" disabled={!add.surah} onClick={() => { call(add.surah, 'PUT', { status: add.status }); setAdd({ ...add, surah: '' }); }}>إضافة</button>
        </div>
      )}
      {!items.length && <p className="muted">لا توجد سور مسجلة بعد.</p>}
      <div className="list">
        {items.map((it) => (
          <div className="card row-card" key={it.surah} data-surah={it.surah}>
            <div className="row-main">
              <strong>سورة {it.name}</strong>
              <span className="muted">
                {it.status === 'memorized' ? `حُفظت ${it.memorizedAt ? fmtDate(it.memorizedAt) : ''}` : 'قيد الحفظ'}
                {it.lastRevisedAt ? ` - آخر مراجعة ${fmtDate(it.lastRevisedAt)}` : ''}
              </span>
            </div>
            <div className="row-side">
              {it.due ? <span className="badge pending">{it.overdueDays > 0 ? `متأخرة ${it.overdueDays} يومًا` : 'تحتاج مراجعة'}</span>
                : <span className={`badge ${it.status === 'memorized' ? 'done' : ''}`}>{it.status === 'memorized' ? 'محفوظة' : 'قيد الحفظ'}</span>}
              {it.status === 'memorized' && <button className="btn small" onClick={() => call(`${it.surah}/revised`, 'POST', {})}>تمت مراجعتها اليوم</button>}
              {canEdit && it.status === 'learning' && <button className="btn small" onClick={() => call(it.surah, 'PUT', { status: 'memorized' })}>تم الحفظ</button>}
              {canEdit && <button className="btn small danger" onClick={() => call(it.surah, 'PUT', { status: 'none' })}>حذف</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
