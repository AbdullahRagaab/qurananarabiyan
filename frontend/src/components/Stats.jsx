import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Skeleton } from './Loading';
import '../stats.css';

// How many phones installed the app, how many people opened the site, and what they did after
// that. Everything comes from the academy's own database, so this screen costs nothing to run
// and needs no service.
const PLATFORM_AR = { android: 'أندرويد', ios: 'آيفون', desktop: 'كمبيوتر', other: 'أخرى' };

// The periods the chart, the funnel and the period figures are read over. The totals at the
// top never move with this choice. «منذ الانطلاق» reads from the launch day the server names
// until now, with no fixed length.
const PERIODS = [
  { key: '1', days: 1, label: 'اليوم', phrase: 'خلال اليوم' },
  { key: '7', days: 7, label: '٧ أيام', phrase: 'خلال آخر ٧ أيام' },
  { key: '30', days: 30, label: '٣٠ يومًا', phrase: 'خلال آخر ٣٠ يومًا' },
  { key: '90', days: 90, label: '٩٠ يومًا', phrase: 'خلال آخر ٩٠ يومًا' },
  { key: 'all', days: null, label: 'منذ الانطلاق', phrase: 'منذ الانطلاق' },
];

const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function longDay(ymd) {
  try {
    return new Date(`${ymd}T00:00:00`).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  } catch (e) {
    return ymd;
  }
}

// The day the site went live, written out, for the line under the period filter.
function fullDay(ymd) {
  try {
    return new Date(`${ymd}T00:00:00`).toLocaleDateString('ar-EG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch (e) {
    return ymd;
  }
}

function shortDay(ymd) {
  const [, m, d] = ymd.split('-').map(Number);
  return `${d}/${m}`;
}

// The line for the chosen period: a bar per day for opens, a gold line and a point per day for
// installs, on one scale so the two can be read against each other. The oldest day sits on the
// right, where the eye starts. Pointing at a day, or tapping it, reads out that day.
function Chart({ days }) {
  const [picked, setPicked] = useState(null);
  const top = Math.max(1, ...days.map((d) => Math.max(d.visits, d.installs)));
  // A round top for the scale, so the gridline numbers are readable.
  const step = Math.max(1, Math.ceil(top / 4));
  const scaleTop = step * 4;
  const lines = [scaleTop, scaleTop - step, scaleTop - step * 2, scaleTop - step * 3, 0];
  const n = days.length || 1;
  // Every day on a week, every fifth on a month, and about eight labels on a longer line.
  const labelEvery = n <= 7 ? 1 : n <= 30 ? 5 : Math.ceil(n / 8);
  const shown = picked === null ? null : days[picked];
  const points = days
    .map((d, i) => `${100 - ((i + 0.5) / n) * 100},${100 - (d.installs / scaleTop) * 100}`)
    .join(' ');

  return (
    <div className="st-chart-wrap">
      <div className="st-readout" aria-live="polite">
        {shown ? (
          <>
            <b>{longDay(shown.date)}</b>
            <span>{fmt(shown.visits)} زيارة، {fmt(shown.installs)} تثبيت</span>
          </>
        ) : (
          <>
            <b>كل يوم</b>
            <span>مرّر على أي يوم، أو اضغط عليه، لعرض أرقامه</span>
          </>
        )}
      </div>
      <div className="st-plot">
        <div className="st-scale" aria-hidden="true">
          {lines.map((v) => <span key={v}>{fmt(v)}</span>)}
        </div>
        <div className="st-chart-body" style={{ '--cols': n }}>
          <div className="st-grid" aria-hidden="true">
            {lines.map((v) => <span key={v} />)}
          </div>
          <div className="st-chart" role="img" aria-label={`الزيارات والتثبيت في ${days.length} يومًا`}>
            <svg className="st-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={points} vectorEffect="non-scaling-stroke" />
            </svg>
            {days.map((d, i) => (
              <button
                type="button"
                key={d.date}
                className={picked === i ? 'st-col on' : i === n - 1 ? 'st-col hi' : 'st-col'}
                aria-label={`${longDay(d.date)}: ${fmt(d.visits)} زيارة، ${fmt(d.installs)} تثبيت`}
                onMouseEnter={() => setPicked(i)}
                onMouseLeave={() => setPicked(null)}
                onFocus={() => setPicked(i)}
                onBlur={() => setPicked(null)}
                onClick={() => setPicked(i)}
              >
                {/* A period with a day or two in it would otherwise stretch one bar across the
                    whole chart. */}
                <span className="st-bar" style={{ height: `${(d.visits / scaleTop) * 100}%`, maxWidth: 64 }} />
                {d.installs > 0 && (
                  <span className="st-dot" style={{ bottom: `${(d.installs / scaleTop) * 100}%` }} />
                )}
              </button>
            ))}
          </div>
          {/* The labels sit inside the plot body, so a short period keeps its bar directly above
              its own date instead of in the middle of an empty chart. */}
          <div className="st-days" aria-hidden="true">
            {days.map((d, i) => <span key={d.date}>{i % labelEvery === 0 ? shortDay(d.date) : ''}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

// The small shape of the same daily line, inside the visits card, so the biggest number on the
// page is not a bare figure.
function Spark({ days }) {
  // One day is a single point, which reads as a stray triangle: no line until there is a
  // second day to draw it between.
  if (days.length < 2) return null;
  const n = days.length || 1;
  const top = Math.max(1, ...days.map((d) => d.visits));
  const pts = days.map((d, i) => `${100 - ((i + 0.5) / n) * 100},${100 - (d.visits / top) * 88}`);
  return (
    <div className="st-spark" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={`M100,100 L${pts.join(' L')} L0,100 Z`} className="st-spark-fill" />
        <polyline points={pts.join(' ')} className="st-spark-line" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

// One step of the funnel: the figure, its share of the people who opened the site, and a bar
// that makes the drop visible.
function FunnelRow({ label, value, of, note }) {
  const share = Math.min(100, pct(value, of));
  // Accounts and payments that predate the counting can outnumber the opens in the same window.
  // Saying that plainly is better than printing a share above 100%.
  const beyond = of > 0 && value > of;
  return (
    <div className="st-funnel-row">
      <div className="st-funnel-top">
        <span>{label}</span>
        <b>{fmt(value)}</b>
      </div>
      <div className="st-funnel-bar" aria-hidden="true"><i style={{ width: `${share}%` }} /></div>
      <div className="st-funnel-note">
        {of === 0
          ? 'لا زيارات في هذه المدة'
          : beyond
            ? 'سجلات سابقة لبدء العدّ، لذلك تزيد عن عدد من فتحوا الموقع'
            : `٪${fmt(share)} ممن فتحوا الموقع`}
        {note && !beyond ? ` · ${note}` : ''}
      </div>
    </div>
  );
}

export default function Stats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [periodKey, setPeriodKey] = useState('all');

  const load = useCallback(() => {
    api('/api/stats/overview')
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  // A number that changes while the screen is open should not need a reload.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  if (!data && error) {
    return (
      <div className="card">
        <p className="muted">{error}</p>
        <button className="btn" onClick={load}>إعادة المحاولة</button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="dash stats-screen st-screen">
        <div className="dash-head"><h1 className="dash-h1">الإحصائيات</h1></div>
        <Skeleton variant="cards" rows={4} />
      </div>
    );
  }

  const { totals, periods, days, platforms, lastInstallAt, launch, countingStart } = data;
  const chosen = PERIODS.find((p) => p.key === periodKey) || PERIODS[PERIODS.length - 1];
  const window = periods[periodKey] || {};
  // «منذ الانطلاق» draws the chart from the launch day the figures are counted from, so the
  // line under the filter, the columns and the numbers all say the same thing.
  const shownFrom = chosen.days ? null : (launch || countingStart);
  const shown = chosen.days ? days.slice(-chosen.days) : days.filter((d) => !shownFrom || d.date >= shownFrom);
  const empty = !totals.visits && !totals.installs;
  const deviceRows = platforms.filter((p) => p.installs > 0);
  const deviceTop = Math.max(1, ...platforms.map((p) => p.installs));
  const rangeLine = periodKey === 'all' && launch
    ? `من ${fullDay(launch)} حتى الآن`
    : chosen.phrase;

  return (
    <div className="dash stats-screen st-screen">
      <div className="st-head">
        <div>
          <h1 className="dash-h1">الإحصائيات</h1>
          <p className="st-sub">الزيارات والتثبيت والتسجيل في الموقع</p>
        </div>
        <div className="st-period">
          <div className="st-seg" role="group" aria-label="مدة الأرقام">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                className={p.key === periodKey ? 'on' : ''}
                aria-pressed={p.key === periodKey}
                onClick={() => setPeriodKey(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="st-range">الفترة المعروضة <b>{rangeLine}</b></div>
        </div>
      </div>

      {empty ? (
        <div className="dash-card stats-empty">
          <b>لا توجد أرقام بعد</b>
          <p className="muted">
            يبدأ العدّ من أول فتح للموقع أو تثبيت للتطبيق. الأرقام تظهر هنا تلقائيًا، ولا حاجة إلى أي إعداد.
          </p>
        </div>
      ) : (
        <>
          <div className="st-hero-row">
            <div className="st-hero">
              <div className="st-krow">
                <span className="st-k">إجمالي الزيارات</span>
                <span className="st-chip">كل فتح للموقع، مع التكرار</span>
              </div>
              <div className="st-big">{fmt(totals.visits)}</div>
              <Spark days={shown} />
              <div className="st-hero-foot">
                <span>{chosen.phrase}: <b>{fmt(window.visits)}</b> زيارة</span>
                {/* The period is already today, so the same figure twice would read as two numbers. */}
                {periodKey !== '1' && <span>اليوم: <b>{fmt(totals.visitsToday)}</b></span>}
              </div>
            </div>

            <div className="st-minis">
              <div className="st-mini">
                <span className="st-mini-k">إجمالي التثبيت</span>
                <b className="st-mini-num">{fmt(totals.installs)}</b>
                <span className="st-mini-hint">تثبيت واحد لكل جهاز</span>
                <span className="st-mini-foot">{chosen.phrase}: <b>{fmt(window.installs)}</b></span>
              </div>
              <div className="st-mini">
                <span className="st-mini-k">إجمالي الزوار المختلفين</span>
                <b className="st-mini-num">{fmt(totals.visitors)}</b>
                <span className="st-mini-hint">كل جهاز يُحسب مرة واحدة</span>
                <span className="st-mini-foot">{chosen.phrase}: <b>{fmt(window.visitors)}</b></span>
              </div>
            </div>
          </div>

          <div className="dash-grid">
            <div className="dash-main">
              <div className="dash-card st-chart-card">
                <div className="st-card-head">
                  <h2>الزيارات والتثبيت</h2>
                  <div className="st-legend">
                    <span><i className="st-key bar" aria-hidden="true" />زيارات</span>
                    <span><i className="st-key line" aria-hidden="true" />تثبيت</span>
                  </div>
                </div>
                <Chart days={shown} />
                {!chosen.days && countingStart && launch && countingStart > launch && (
                  <p className="st-funnel-note">العدّ بدأ من {fullDay(countingStart)}، فما قبله بلا أرقام زيارة.</p>
                )}
              </div>

              <div className="dash-card st-funnel-card">
                <div className="st-card-head"><h2>من الزيارة إلى الاشتراك</h2></div>
                <div className="st-funnel">
                  <FunnelRow label="فتحوا الموقع" value={window.visitors} of={window.visitors} />
                  <FunnelRow label="أنشأوا حسابًا" value={window.accounts} of={window.visitors} />
                  <FunnelRow
                    label="اشتركوا ودفعوا"
                    value={window.subscribers}
                    of={window.visitors}
                    note={window.accounts ? `٪${fmt(pct(window.subscribers, window.accounts))} ممن أنشأوا حسابًا` : ''}
                  />
                </div>
                <p className="muted st-note">
                  الأرقام من سجلات الأكاديمية نفسها: الحسابات التي أُنشئت في الفترة، والاشتراكات التي تأكّد دفعها فيها.
                </p>
              </div>
            </div>

            <aside className="dash-side">
              <div className="dash-card">
                <div className="dash-card-head">طلبات التسجيل والحصص</div>
                <div className="dash-stats">
                  <div><b>{fmt(window.registrations)}</b><span>طلب تسجيل</span></div>
                  <div><b>{fmt(window.pendingRegistrations)}</b><span>بانتظار الموافقة</span></div>
                  <div><b>{fmt(window.sessions)}</b><span>حصة</span></div>
                  <div><b>{fmt(window.installs)}</b><span>تثبيت</span></div>
                </div>
              </div>

              <div className="dash-card">
                <div className="dash-card-head">التثبيت حسب الجهاز</div>
                {deviceRows.length === 0 ? (
                  <p className="muted">لم يثبّت أحد التطبيق بعد.</p>
                ) : (
                  <div className="stats-devices">
                    {deviceRows.map((p) => (
                      <div className="stats-device" key={p.name}>
                        <span className="stats-device-name">{PLATFORM_AR[p.name] || p.name}</span>
                        <span className="stats-device-bar">
                          <i style={{ width: `${(p.installs / deviceTop) * 100}%` }} />
                        </span>
                        <b>{fmt(p.installs)}</b>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="dash-card">
                <div className="dash-card-head">اليوم</div>
                <div className="dash-stats">
                  <div><b>{fmt(totals.visitsToday)}</b><span>زيارة اليوم</span></div>
                  <div><b>{fmt(totals.installsToday)}</b><span>تثبيت اليوم</span></div>
                </div>
                <p className="muted st-note">
                  الإجمالي في الأعلى من أول يوم ولا يتغير مع الفترة المختارة، والفترة تؤثر في الرسم والأرقام التي تحته.
                  ويُحسب التثبيت مرة واحدة لكل جهاز، والزائر مرة واحدة مهما تكرّرت زياراته.
                </p>
                {lastInstallAt && (
                  <p className="muted st-note">
                    آخر تثبيت: {new Date(lastInstallAt).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                )}
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

