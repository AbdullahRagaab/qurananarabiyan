import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { arDigits, fmtDate, fmtMonth, progressTypeAr, sessionStatusAr, subStatusAr } from '../helpers';
import { Spinner } from './Loading';

// Everything a teacher may know about one of his students in one place: how far he has got,
// the reports written for him, the subscriptions he sent, and his attendance in the teacher's
// own classes. Read only: the corrections stay on the class itself, where they belong.
export default function StudentFile({ student, onClose }) {
  const panel = useRef(null);
  const [summary, setSummary] = useState(null);
  const [reports, setReports] = useState([]);
  const [subs, setSubs] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const [sum, prog, sessions, subList] = await Promise.all([
          api(`/api/progress/summary?studentId=${student._id}`),
          api(`/api/progress?studentId=${student._id}`),
          api('/api/sessions'),
          api(`/api/subscriptions?studentId=${student._id}`),
        ]);
        // His classes are the ones on my own list that name him on the roster, so the
        // attendance below can only ever be my classes.
        const mine = (sessions.sessions || []).filter(
          (s) => (s.students || []).some((x) => String(x._id || x) === String(student._id))
        );
        let marks = {};
        if (mine.length) {
          const ids = mine.map((s) => s._id).join(',');
          const d = await api(`/api/progress/attendance?sessionIds=${ids}&studentIds=${student._id}`);
          for (const m of d.marks || []) marks[`${m.student}|${m.session}`] = m;
        }
        if (!alive) return;
        setSummary(sum.summary || null);
        setReports((prog.progress || []).filter((p) => p.type !== 'attendance'));
        setSubs(subList.subscriptions || []);
        setClasses(
          mine
            .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`))
            .map((s) => ({ session: s, mark: marks[`${student._id}|${s._id}`] || null }))
        );
      } catch (e) {
        if (alive) setError(e.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [student._id]);

  // The panel opens under the list he tapped, so it is brought into view instead of leaving
  // him to scroll and wonder whether the tap did anything.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [student._id]);

  const attended = classes.filter((c) => c.mark && c.mark.status !== 'absent').length;
  const absent = classes.filter((c) => c.mark && c.mark.status === 'absent').length;
  const unmarked = classes.length - attended - absent;

  return (
    <div className="card" data-testid="student-file" ref={panel}>
      <div className="row-card" style={{ marginBottom: 2 }}>
        <div className="row-main">
          <h3 style={{ margin: 0 }}>{student.name}</h3>
          {student.phone && <span className="muted" dir="ltr">{student.phone}</span>}
        </div>
        <div className="row-side">
          <button type="button" className="btn small" onClick={onClose}>إغلاق</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {loading && <p className="muted"><Spinner small /> جارٍ التحميل...</p>}

      {!loading && !error && (
        <>
          {summary && (
            <div className="stats">
              <div className="stat"><b>{arDigits(summary.totalPages)}</b><span>صفحة محفوظة</span></div>
              <div className="stat"><b>{arDigits(summary.monthPages)}</b><span>صفحات هذا الشهر</span></div>
              <div className="stat"><b>{arDigits(summary.memorized)}</b><span>سورة محفوظة</span></div>
              <div className="stat"><b style={summary.due ? { color: '#b45309' } : undefined}>{arDigits(summary.due || 0)}</b><span>تحتاج مراجعة</span></div>
              <div className="stat"><b>{arDigits(summary.reports)}</b><span>تقرير حصة</span></div>
            </div>
          )}

          <h4>الحضور والغياب في حصصي</h4>
          {!classes.length ? (
            <p className="muted">لم تُسجّل له حصة عندك بعد.</p>
          ) : (
            <>
              <p className="muted">
                حضر {arDigits(attended)} من {arDigits(classes.length)} حصة
                {absent ? ` - غاب ${arDigits(absent)}` : ''}
                {unmarked ? ` - ${arDigits(unmarked)} بلا تسجيل` : ''}
              </p>
              <div className="list">
                {classes.map(({ session, mark }) => (
                  <div className="row-card" key={session._id}>
                    <div className="row-main">
                      <strong>{session.title}</strong>
                      <span className="muted">{fmtDate(session.date)}</span>
                    </div>
                    <div className="row-side wrap">
                      <span className={`badge ${session.status}`}>{sessionStatusAr[session.status] || session.status}</span>
                      {mark ? (
                        <span className={`badge ${mark.status === 'absent' ? 'rejected' : 'confirmed'}`}>
                          {mark.status === 'absent' ? 'غائب' : 'حاضر'}
                        </span>
                      ) : (
                        <span className="badge">بلا تسجيل</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <h4>الاشتراكات</h4>
          {!subs.length ? (
            <p className="muted">لا توجد اشتراكات مسجلة.</p>
          ) : (
            <div className="list">
              {subs.map((s) => (
                <div className="row-card" key={s._id}>
                  <div className="row-main">
                    <strong>شهر {fmtMonth(s.month)}</strong>
                    <span className="muted">
                      {arDigits(s.amount)} جنيه{s.plan ? ` - ${s.plan}` : ''}
                      {s.remaining > 0 ? ` - المتبقي ${arDigits(s.remaining)} جنيه` : ''}
                    </span>
                  </div>
                  <div className="row-side">
                    <span className={`badge ${s.status}`}>{subStatusAr[s.status] || s.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h4>تقارير الحصص</h4>
          {!reports.length ? (
            <p className="muted">لا توجد تقارير مسجلة.</p>
          ) : (
            <div className="list">
              {reports.map((p) => (
                <div className="card row-card" key={p._id}>
                  <div className="row-main">
                    <strong>
                      {progressTypeAr[p.type] || p.type}
                      {p.surah ? ` - سورة ${p.surah}` : ''}
                      {p.pages != null ? ` - ${p.pages} صفحة` : ''}
                    </strong>
                    <span className="muted">{fmtDate(p.date)} - المعلم: {p.teacher?.name || '-'}</span>
                    {p.notes && <span className="muted">{p.notes}</span>}
                  </div>
                  {p.grade != null && <div className="row-side"><span className="badge grade">{p.grade}/10</span></div>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
