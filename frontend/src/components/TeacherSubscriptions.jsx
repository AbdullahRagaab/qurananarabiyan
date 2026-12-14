import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import PaymentReview from './PaymentReview';
import { toast } from './Toast';
import { arDigits, fmtDateTime, fmtMonth, methodAr, subStatusAr } from '../helpers';

// A teacher's own view of the transfers his students sent: the same rows the admin reviews,
// narrowed on the server to the students on his class rosters. He confirms or rejects a
// transfer; the student gets the same notification either way.
const FILTERS = [
  { key: '', label: 'الكل' },
  { key: 'pending', label: 'بانتظار المراجعة' },
  { key: 'confirmed', label: 'مؤكدة' },
  { key: 'rejected', label: 'مرفوضة' },
];

export default function TeacherSubscriptions() {
  const [subs, setSubs] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [review, setReview] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    const qs = filter ? `?status=${filter}` : '';
    api(`/api/subscriptions${qs}`)
      .then((d) => {
        setSubs(d.subscriptions || []);
        setError('');
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filter]);
  useEffect(load, [load]);

  async function onReview(sub, status, adminNote) {
    setError('');
    setMsg('');
    try {
      await api(`/api/subscriptions/${sub._id}`, { method: 'PATCH', body: { status, adminNote } });
      const done = status === 'confirmed' ? 'تم تأكيد الاشتراك، والطالب وصله إشعار.' : 'تم رفض الاشتراك، والطالب وصله إشعار.';
      setMsg(done);
      toast(status === 'confirmed' ? 'تم تأكيد الاشتراك.' : 'تم رفض الاشتراك.');
      setReview(null);
      load();
    } catch (e) {
      setError(e.message);
      toast(e.message, { type: 'error' });
    }
  }

  const waiting = subs.filter((s) => s.status === 'pending').length;

  return (
    <div>
      <div className="row-actions" style={{ marginBottom: 10 }}>
        {FILTERS.map((f) => (
          <button
            key={f.key || 'all'}
            type="button"
            className={`btn small ${filter === f.key ? 'primary' : ''}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
            {f.key === 'pending' && waiting ? ` (${arDigits(waiting)})` : ''}
          </button>
        ))}
      </div>

      {msg && <div className="info-note">{msg}</div>}
      {error && <div className="error">{error}</div>}

      {loading ? (
        <p className="muted">جارٍ التحميل...</p>
      ) : !subs.length ? (
        <div className="card empty-state">
          <p className="muted">
            {filter
              ? 'لا توجد اشتراكات بهذه الحالة.'
              : 'لم يرسل طلابك أي اشتراك بعد. عندما يرسل الطالب إثبات التحويل يظهر هنا لتراجعه.'}
          </p>
        </div>
      ) : (
        <div className="list">
          {subs.map((s) => (
            <div className="card row-card" key={s._id}>
              <div className="row-main">
                <strong>{s.student?.name || s.studentName || 'طالب'}</strong>
                <span className="muted">
                  شهر {fmtMonth(s.month)} - {s.amount} جنيه - {s.plan}
                </span>
                <span className="muted">
                  {methodAr[s.method] || s.method}
                  {s.senderNumber ? ` - من ${s.senderNumber}` : ''} - {fmtDateTime(s.createdAt)}
                </span>
                {s.status !== 'pending' && s.reviewedAt && (
                  <span className="muted">تمت المراجعة في {fmtDateTime(s.reviewedAt)}</span>
                )}
                {s.adminNote && <span className="muted">ملاحظة: {s.adminNote}</span>}
              </div>
              <div className="row-side">
                {s.amountMatches === false && <span className="badge rejected">المبلغ غير مطابق</span>}
                {s.remaining > 0 && <span className="badge pending">المتبقي {s.remaining} جنيه</span>}
                <span className={`badge ${s.status}`}>{subStatusAr[s.status] || s.status}</span>
                <button
                  type="button"
                  className={`btn small ${s.status === 'pending' ? 'primary' : ''}`}
                  onClick={() => setReview(s)}
                >
                  {s.status === 'pending' ? 'مراجعة' : 'عرض'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {review && (
        <div className="teacher-subs-review">
          <PaymentReview sub={review} onClose={() => setReview(null)} onReview={onReview} />
        </div>
      )}
    </div>
  );
}
