import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { currentMonth, fmtDate, fmtMonth, fmtTime, methodAr, progressTypeAr, sessionStatusAr, subStatusAr } from '../helpers';
import { Spinner } from './Loading';
import { useAuth } from '../store';
import { askConfirm } from './Confirm';
import { saveElementAsPdf, pdfFileName } from '../pdf';
import MonthPicker from './MonthPicker';

// Monthly report. If fixedStudentId is null, shows a student picker (teacher/admin).
export default function Report({ fixedStudentId }) {
  const { user } = useAuth();
  const canDelete = user && user.role !== 'student';
  const [students, setStudents] = useState([]);
  const [studentId, setStudentId] = useState(fixedStudentId || '');
  const [month, setMonth] = useState(currentMonth());
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const reportRef = useRef(null);

  useEffect(() => {
    if (!fixedStudentId) {
      api('/api/users?role=student').then((d) => setStudents((d.users || []).filter((u) => u.active))).catch(() => {});
    }
  }, [fixedStudentId]);

  useEffect(() => {
    if (fixedStudentId) setStudentId(fixedStudentId);
  }, [fixedStudentId]);

  async function load(e) {
    e && e.preventDefault();
    if (!studentId || !month) return;
    setError('');
    setBusy(true);
    try {
      const d = await api(`/api/reports/monthly?studentId=${studentId}&month=${month}`);
      setReport(d.report);
    } catch (err) {
      setError(err.message);
      setReport(null);
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(p) {
    const ok = await askConfirm({
      message: 'سيتم حذف هذا التسجيل من متابعة الطالب. لا يمكن التراجع بعد الحذف.',
      danger: true,
      confirmLabel: 'حذف',
      cancelLabel: 'تراجع',
    });
    if (!ok) return;
    try {
      await api(`/api/progress/${p._id}`, { method: 'DELETE' });
      setReport((r) => (r ? { ...r, progress: r.progress.filter((x) => x._id !== p._id) } : r));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <form className="card form-card" onSubmit={load}>
        <h3>التقرير الشهري</h3>
        <div className="grid2">
          {!fixedStudentId && students.length > 0 && (
            <label>الطالب
              <select value={studentId} onChange={(e) => setStudentId(e.target.value)} required>
                <option value="">اختر الطالب</option>
                {students.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </label>
          )}
          <MonthPicker value={month} onChange={setMonth} />
        </div>
        {!fixedStudentId && !students.length && (
          <p className="muted">لم تُسند إليك حصص بطلاب بعد. عندما تُضاف حصة باسمك ويُحدد طلابها، تظهر تقاريرهم هنا.</p>
        )}
        {error && <div className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? <><Spinner small /> جارٍ التحميل...</> : 'عرض التقرير'}</button>
      </form>

      {report && (
        <div className="card report" ref={reportRef}>
          <div className="report-head">
            <h3>تقرير {report.student.name} - شهر {fmtMonth(report.month)}</h3>
            <button
              type="button"
              className="btn small no-pdf"
              disabled={pdfBusy}
              onClick={async () => {
                setPdfBusy(true);
                setError('');
                try {
                  await saveElementAsPdf(reportRef.current, pdfFileName(report.student.name, report.month));
                } catch (e) {
                  setError(e.message || 'تعذر حفظ الملف، حاول مرة أخرى');
                } finally {
                  setPdfBusy(false);
                }
              }}
            >
              {pdfBusy ? 'جارٍ الحفظ...' : 'حفظ PDF'}
            </button>
          </div>
          {report.student.teacher && (
            <div className="avatar-row">
              {report.student.teacher.photo
                ? <img className="avatar avatar-img sm" src={report.student.teacher.photo} alt="" />
                : null}
              <div>
                <p className="muted">المعلم: {report.student.teacher.name}</p>
                {report.student.teacher.bio && <p className="muted teacher-bio">{report.student.teacher.bio}</p>}
              </div>
            </div>
          )}
          <div className="stats">
            <div className="stat"><b>{report.sessionsTotal}</b><span>حصة مجدولة</span></div>
            <div className="stat"><b>{report.sessionsDone}</b><span>حصة تمت</span></div>
            <div className="stat"><b>{report.attendanceMarks}</b><span>تسجيل حضور</span></div>
            <div className="stat"><b>{report.averageGrade ?? '-'}</b><span>متوسط التقييم</span></div>
            <div className="stat">
              <b>{report.subscription ? subStatusAr[report.subscription.status] : 'لا يوجد'}</b>
              <span>اشتراك الشهر{report.subscription ? ` (${report.subscription.amount} ج - ${methodAr[report.subscription.method]})` : ''}</span>
            </div>
          </div>

          <h4>الحصص</h4>
          {report.sessions.length === 0 ? <p className="muted">لا توجد حصص هذا الشهر.</p> : (
            <table>
              <thead><tr><th>الحصة</th><th>التاريخ</th><th>الوقت</th><th>المعلم</th><th>الحالة</th></tr></thead>
              <tbody>
                {report.sessions.map((s) => (
                  <tr key={s._id}>
                    <td>{s.title}</td><td>{fmtDate(s.date)}</td><td>{fmtTime(s.time)}</td>
                    <td>{s.teacher?.name || '-'}</td><td>{sessionStatusAr[s.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h4>متابعة التقدم</h4>
          {report.progress.length === 0 ? <p className="muted">لا توجد متابعة مسجلة هذا الشهر.</p> : (
            <table>
              <thead><tr><th>التاريخ</th><th>النوع</th><th>السورة</th><th>الصفحات</th><th>من - إلى</th><th>التقييم</th><th>ملاحظات</th>{canDelete && <th />}</tr></thead>
              <tbody>
                {report.progress.map((p) => (
                  <tr key={p._id}>
                    <td>{fmtDate(p.date)}</td>
                    <td>{progressTypeAr[p.type]}</td>
                    <td>{p.surah || '-'}</td>
                    <td>{p.pages != null ? p.pages : '-'}</td>
                    <td>{p.fromAyah != null ? `${p.fromAyah} - ${p.toAyah ?? ''}` : '-'}</td>
                    <td>{p.grade != null ? `${p.grade}/10` : '-'}</td>
                    <td>{p.notes || '-'}</td>
                    {canDelete && (
                      <td>
                        <button type="button" className="btn small" onClick={() => removeEntry(p)}>حذف</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
