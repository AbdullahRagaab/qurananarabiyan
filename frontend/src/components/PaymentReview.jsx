import { useEffect, useState } from 'react';
import { fetchReceiptUrl } from '../api';
import { Spinner } from './Loading';
import { fmtDateTime, fmtMonth, methodAr, subStatusAr } from '../helpers';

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
            <span className="muted"> شهر {fmtMonth(sub.month)}</span>
          </div>
          <button className="btn small" onClick={onClose}>إغلاق</button>
        </div>

        {sub.lowFlag && (
          <div className="warn low-flag">
            <b>تحويل أقل من نصف سعر الباقة.</b> راجعه بنفسك قبل التأكيد.
          </div>
        )}
        {mismatch && (
          <div className="warn">
            تنبيه: المبلغ الذي كتبه الطالب ({sub.amount} جنيه) غير مطابق لسعر الباقة
            {expected != null ? ` (${expected} جنيه)` : ''}. راجع التحويل قبل التأكيد.
          </div>
        )}
        {expected != null && sub.remaining > 0 && (
          <div className="info-note shortfall">
            ناقص على الطالب <b>{sub.remaining} جنيه</b>
            {sub.paidTotal ? ` (دفع ${sub.paidTotal} من ${expected})` : ''}. إن أكدت هذا التحويل يبقى الشهر غير مفعّل حتى يكتمل المبلغ.
          </div>
        )}
        {expected == null && (
          <div className="info-note">سعر الباقة "{sub.plan}" غير مسجل، فلا تتم مطابقة المبلغ تلقائيًا.</div>
        )}

        <div className="review-grid">
          <div className="review-shot">
            {/* The frame is there before the picture is, so the modal never resizes around it. */}
            <div className="review-shot-box">
              {shot ? (
                <img src={shot} alt="لقطة شاشة التحويل" onClick={() => window.open(shot, '_blank')} />
              ) : sub.hasReceipt ? (
                <span className="review-shot-wait" role="status">
                  {!shotError && <Spinner small />}
                  <span>{shotError || 'جارٍ تحميل الصورة...'}</span>
                </span>
              ) : (
                <span className="muted">لا توجد صورة مرفقة.</span>
              )}
            </div>
            <button
              className="btn small"
              disabled={!shot}
              onClick={() => shot && window.open(shot, '_blank')}
            >
              فتح الصورة بحجم كامل
            </button>
          </div>

          <div className="review-facts">
            <div className="fact"><span>المبلغ المكتوب</span><b>{sub.amount} جنيه</b></div>
            <div className="fact"><span>سعر الباقة</span><b>{expected != null ? `${expected} جنيه` : 'غير مسجل'}</b></div>
            <div className="fact"><span>المدفوع المؤكد</span><b>{sub.paidTotal || 0} جنيه</b></div>
            {expected != null && <div className="fact"><span>الباقي على الطالب</span><b>{sub.remaining} جنيه</b></div>}
            <div className="fact"><span>الباقة</span><b>{sub.plan}</b></div>
            <div className="fact"><span>طريقة الدفع</span><b>{methodAr[sub.method] || sub.method}</b></div>
            <div className="fact"><span>الرقم المحوّل منه</span><b dir="ltr">{sub.senderNumber || '-'}</b></div>
            <div className="fact"><span>رقم الطالب</span><b dir="ltr">{sub.student?.phone || '-'}</b></div>
            <div className="fact"><span>وقت التحويل (من الطالب)</span><b>{sub.paidAt ? fmtDateTime(sub.paidAt) : '-'}</b></div>
            <div className="fact"><span>وقت وصول الطلب</span><b>{fmtDateTime(sub.createdAt)}</b></div>
            {sub.reference && <div className="fact"><span>رقم العملية</span><b dir="ltr">{sub.reference}</b></div>}
            <div className="fact"><span>المعلم</span><b>{sub.teacherName || 'غير مربوط بمعلم'}</b></div>
            <div className="fact"><span>الحالة</span><b>{subStatusAr[sub.status]}</b></div>
          </div>
        </div>

        {sub.status === 'pending' ? (
          <>
            <label>ملاحظة (تظهر للطالب عند الرفض)
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: المبلغ ناقص 50 جنيه" />
            </label>
            <div className="btn-row">
              <button className="btn primary" disabled={!!busy} onClick={() => act('confirmed')}>
                {busy === 'confirmed' ? 'جارٍ التأكيد...' : 'تأكيد الاشتراك'}
              </button>
              <button className="btn danger" disabled={!!busy} onClick={() => act('rejected')}>
                {busy === 'rejected' ? 'جارٍ الرفض...' : 'رفض'}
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
