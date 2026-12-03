import { useEffect, useState } from 'react';
import { fetchReceiptUrl } from '../api';
import { fmtDateTime, methodAr, subStatusAr } from '../helpers';

// One modal to review a manual transfer: screenshot, sender number, amount, times.
export default function PaymentReview({ sub, onClose, onReview }) {
  const [note, setNote] = useState(sub.adminNote || '');
  const [busy, setBusy] = useState('');
  const [shot, setShot] = useState('');
  const [shotError, setShotError] = useState('');

  useEffect(() => {
    if (!sub.hasReceipt) return;
    let url = '';
    let disposed = false;
    fetchReceiptUrl(sub._id)
      .then((u) => {
        url = u;
        if (disposed) URL.revokeObjectURL(u);
        else setShot(u);
      })
      .catch((e) => !disposed && setShotError(e.message));
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [sub._id, sub.hasReceipt]);
  const expected = sub.expectedAmount;
  const mismatch = sub.amountMatches === false || (expected != null && Number(sub.amount) !== Number(expected));

  async function act(status) {
    setBusy(status);
    try {
      await onReview(sub, status, status === 'rejected' ? note : '');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal review-modal">
        <div className="modal-head">
          <div>
            <strong>مراجعة تحويل - {sub.student?.name || 'طالب'}</strong>
            <span className="muted"> شهر {sub.month}</span>
          </div>
          <button className="btn small" onClick={onClose}>إغلاق</button>
        </div>

        {mismatch && (
          <div className="warn">
            تنبيه: المبلغ اللي الطالب كتبه ({sub.amount} جنيه) مش مطابق لسعر الباقة
            {expected != null ? ` (${expected} جنيه)` : ''}. راجع التحويل قبل التأكيد.
          </div>
        )}
        {expected == null && (
          <div className="info-note">سعر الباقة "{sub.plan}" مش متسجل، فمفيش مطابقة مبلغ تلقائية.</div>
        )}

        <div className="review-grid">
          <div className="review-shot">
            {shot ? (
              <img src={shot} alt="سكرين شوت التحويل" onClick={() => window.open(shot, '_blank')} />
            ) : sub.hasReceipt ? (
              <p className="muted">{shotError || 'جاري تحميل الصورة...'}</p>
            ) : (
              <p className="muted">مفيش صورة مرفقة.</p>
            )}
            {shot && (
              <button className="btn small" onClick={() => window.open(shot, '_blank')}>فتح الصورة بحجم كامل</button>
            )}
          </div>

          <div className="review-facts">
            <div className="fact"><span>المبلغ المكتوب</span><b>{sub.amount} جنيه</b></div>
            <div className="fact"><span>سعر الباقة</span><b>{expected != null ? `${expected} جنيه` : 'غير مسجل'}</b></div>
            <div className="fact"><span>الباقة</span><b>{sub.plan}</b></div>
            <div className="fact"><span>طريقة الدفع</span><b>{methodAr[sub.method] || sub.method}</b></div>
            <div className="fact"><span>الرقم المحوّل منه</span><b dir="ltr">{sub.senderNumber || '-'}</b></div>
            <div className="fact"><span>رقم الطالب</span><b dir="ltr">{sub.student?.phone || '-'}</b></div>
            <div className="fact"><span>وقت التحويل (من الطالب)</span><b>{sub.paidAt ? fmtDateTime(sub.paidAt) : '-'}</b></div>
            <div className="fact"><span>وقت وصول الطلب</span><b>{fmtDateTime(sub.createdAt)}</b></div>
            {sub.reference && <div className="fact"><span>رقم العملية</span><b dir="ltr">{sub.reference}</b></div>}
            <div className="fact"><span>الحالة</span><b>{subStatusAr[sub.status]}</b></div>
          </div>
        </div>

        {sub.status === 'pending' ? (
          <>
            <label>ملاحظة (بتظهر للطالب لو رفضت)
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: المبلغ ناقص 50 جنيه" />
            </label>
            <div className="btn-row">
              <button className="btn primary" disabled={!!busy} onClick={() => act('confirmed')}>
                {busy === 'confirmed' ? 'جاري التأكيد...' : 'تأكيد الاشتراك'}
              </button>
              <button className="btn danger" disabled={!!busy} onClick={() => act('rejected')}>
                {busy === 'rejected' ? 'جاري الرفض...' : 'رفض'}
              </button>
            </div>
          </>
        ) : (
          <p className="muted">
            تمت المراجعة{ sub.reviewedAt ? ` في ${fmtDateTime(sub.reviewedAt)}` : '' }
            {sub.adminNote ? ` - ملاحظة: ${sub.adminNote}` : ''}
          </p>
        )}
      </div>
    </div>
  );
}
