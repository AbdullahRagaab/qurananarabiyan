import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { currentMonth, fmtMonth, arDigits } from '../helpers';
import { Skeleton } from './Loading';
import { saveElementAsPdf, pdfFileName } from '../pdf';

// Monthly report for parents: one card per student with the ready message, a one-tap
// WhatsApp link, and a real PDF file. Nothing is sent from here; the admin taps send himself.
const iconCopy = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
);
const iconPdf = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M5 21h14" />
  </svg>
);
const iconCheck = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m4 12 5 5L20 6" />
  </svg>
);
const iconWa = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.3-.6.8-.8 1-.1.2-.3.2-.5.1-.3-.1-1.2-.4-2.2-1.3-.8-.7-1.3-1.6-1.5-1.9-.1-.3 0-.4.1-.5l.4-.5c.1-.1.2-.3.3-.5.1-.1 0-.3 0-.4 0-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.5-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.7 2.6 4.1 3.6 2 .8 2.4.7 2.9.6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .2-1.1-.1-.2-.2-.2-.4-.3z" />
  </svg>
);

// Copies text and says how it went. The clipboard API is blocked on some phones (and on
// any page not served over https), so a hidden textarea is tried next; when both fail the
// caller selects the text on screen so he can copy it by hand and is told so.
async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return 'clipboard';
    } catch (e) { /* fall through */ }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) return 'exec';
  } catch (e) { /* fall through */ }
  return 'failed';
}

const subBadge = (sub) => {
  if (!sub) return { cls: 'rejected', label: 'الاشتراك مش مسجل' };
  if (sub.status === 'confirmed') return { cls: 'confirmed', label: 'مدفوع' };
  if (sub.status === 'pending') return { cls: 'pending', label: 'تحت المراجعة' };
  return { cls: 'rejected', label: 'غير مدفوع' };
};

export default function ParentReports() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const [pdfBusy, setPdfBusy] = useState('');
  const [copied, setCopied] = useState({ id: '', state: '' });
  const copyTimer = useRef(null);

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
    setError('');
    const how = await copyText(row.text);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    if (how === 'failed') {
      // Nothing could reach the clipboard: select the message so he can copy it by hand.
      const box = document.querySelector(`#report-card-${row._id} .rc-text`);
      if (box) {
        const range = document.createRange();
        range.selectNodeContents(box);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
      setCopied({ id: row._id, state: 'manual' });
      setError('المتصفح منع النسخ، اتحددلك نص الرسالة، اضغط عليه مطولًا واختار «نسخ».');
    } else {
      setCopied({ id: row._id, state: 'done' });
      setMsg(`تم نسخ تقرير ${row.name}`);
    }
    copyTimer.current = setTimeout(() => setCopied({ id: '', state: '' }), 3000);
  }

  async function savePdf(row) {
    setError('');
    setMsg('');
    setPdfBusy(row._id);
    try {
      await saveElementAsPdf(document.getElementById(`report-card-${row._id}`), pdfFileName(row.name, month));
      setMsg(`تم حفظ تقرير ${row.name} كملف PDF`);
    } catch (e) {
      setError(e.message || 'تعذر حفظ الملف، جرّب تاني');
    } finally {
      setPdfBusy('');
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
        {rows.map((r) => {
          const badge = subBadge(r.subscription);
          const editingThis = editing === r._id;
          return (
            <div className="card report-card" key={r._id} id={`report-card-${r._id}`} data-student={r.name}>
              <div className="rc-body">
                <div className="rc-head">
                  <div>
                    <h3>{r.name}</h3>
                    <span className="muted rc-stats">
                      حضر {arDigits(r.stats.attended)} من {arDigits(r.stats.sessionsTotal)} حصة
                      {r.stats.absences ? ` · غاب عن ${arDigits(r.stats.absences)}` : ''}
                      {r.stats.averageGrade != null ? ` · تقييم ${arDigits(r.stats.averageGrade)}/١٠` : ''}
                    </span>
                  </div>
                  <span className={`badge ${badge.cls}`}>{badge.label}</span>
                </div>

                <div className="rc-phone">
                  {editingThis ? (
                    <div className="rc-phone-edit">
                      <input dir="ltr" placeholder="01xxxxxxxxx" value={draft} onChange={(e) => setDraft(e.target.value)} />
                      <button className="btn small primary" onClick={() => savePhone(r)}>حفظ</button>
                      <button className="btn small" onClick={() => setEditing(null)}>إلغاء</button>
                    </div>
                  ) : r.waPhone ? (
                    <>
                      <span className="muted">ولي الأمر</span>
                      <span className="rc-num" dir="ltr">
                        +{r.waPhone}
                        <button
                          className="btn small linkish"
                          onClick={() => { setEditing(r._id); setDraft(r.guardianPhone || ''); }}
                        >
                          تعديل
                        </button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="muted">مفيش رقم ولي أمر محفوظ</span>
                      <button
                        className="btn small"
                        onClick={() => { setEditing(r._id); setDraft(r.guardianPhone || ''); }}
                      >
                        ضيف رقم
                      </button>
                    </>
                  )}
                </div>

                <div className="rc-text">{r.text}</div>
              </div>

              <div className="rc-actions no-pdf">
                <button
                  className={`btn small${copied.id === r._id && copied.state === 'done' ? ' copied' : ''}`}
                  onClick={() => copy(r)}
                  data-testid="copy-text"
                >
                  {copied.id === r._id && copied.state === 'done' ? iconCheck : iconCopy}
                  {copied.id === r._id && copied.state === 'done' ? 'تم النسخ' : 'نسخ النص'}
                </button>
                {r.waPhone ? (
                  <a className="btn small primary" href={waLink(r)} target="_blank" rel="noreferrer">{iconWa} واتساب</a>
                ) : (
                  <span className="btn small disabled" aria-disabled="true" data-testid="wa-disabled">{iconWa} واتساب</span>
                )}
                <button className="btn small" onClick={() => savePdf(r)} disabled={pdfBusy === r._id}>
                  {iconPdf} {pdfBusy === r._id ? 'جارٍ الحفظ...' : 'حفظ PDF'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="muted small">شهر {fmtMonth(month)}</p>
    </div>
  );
}
