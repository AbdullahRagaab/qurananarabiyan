import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Skeleton } from './Loading';

// How many phones installed the app, and how many people opened the site. The numbers come
// from the academy's own database, so this screen costs nothing to run and needs no service.
const PLATFORM_AR = { android: 'أندرويد', ios: 'آيفون', desktop: 'كمبيوتر', other: 'أخرى' };

// The periods the chart and the period figures can be read over. The all-time figures at the
// top never move with this choice.
const PERIODS = [
  { days: 7, label: '٧ أيام', phrase: 'خلال آخر ٧ أيام' },
  { days: 30, label: '٣٠ يومًا', phrase: 'خلال آخر ٣٠ يومًا' },
  { days: 90, label: '٩٠ يومًا', phrase: 'خلال آخر ٩٠ يومًا' },
];

const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');

function longDay(ymd) {
  try {
    return new Date(`${ymd}T00:00:00`).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  } catch (e) {
    return ymd;
  }
}

function shortDay(ymd) {
  const [, m, d] = ymd.split('-').map(Number);
  return `${d}/${m}`;
}

// One figure that is an all-time total, with the figure for the chosen period written plainly
// underneath. The label says «إجمالي» above the number, so the total can never be read as a
// 30-day number.
function StatTile({ label, value, sub }) {
  return (
    <div className="stats-tile">
      <span className="stats-tile-label">{label}</span>
      <b className={Number(value) ? 'stats-tile-num' : 'stats-tile-num zero'}>{fmt(value)}</b>
      {sub && <span className="stats-tile-sub">{sub}</span>}
    </div>
  );
}

// The line for the chosen period: a bar per day for opens, a dot per day for installs, both on
// one scale so the two can be read against each other. The oldest day sits on the right, where
// the eye starts.
function Chart({ days }) {
  const top = Math.max(1, ...days.map((d) => Math.max(d.visits, d.installs)));
  const busiest = days.reduce((a, d) => (d.visits > a.visits ? d : a), days[0] || { visits: 0 });
  const total = days.reduce((a, d) => a + d.visits, 0);
  const summary = `${days.length} يومًا: ${total} زيارة، وأكثر يوم ${longDay(busiest.date)} بـ ${busiest.visits} زيارة`;
  return (
    <div className="stats-chart-wrap">
      <div className="stats-chart" role="img" aria-label={summary}>
        {days.map((d) => (
          <div className="stats-col" key={d.date} title={`${longDay(d.date)}: ${d.visits} زيارة، ${d.installs} تثبيت`}>
            <span className="stats-bar" style={{ height: `${(d.visits / top) * 100}%` }} />
            {d.installs > 0 && (
              <span className="stats-dot" style={{ bottom: `${(d.installs / top) * 100}%` }} />
            )}
          </div>
        ))}
      </div>
      <div className="stats-axis" aria-hidden="true">
        <span>{shortDay(days[0]?.date || '')}</span>
        <span>اليوم</span>
      </div>
    </div>
  );
}

export default function Stats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState(30);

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
      <div className="dash stats-screen">
        <div className="dash-head"><h1 className="dash-h1">الإحصائيات</h1></div>
        <Skeleton variant="cards" rows={4} />
      </div>
    );
  }

  const { totals, periods, days, platforms, lastInstallAt } = data;
  const chosen = PERIODS.find((p) => p.days === period) || PERIODS[1];
  const window = periods[period] || { visits: 0, installs: 0, visitors: 0 };
  const shown = days.slice(-period);
  const empty = !totals.visits && !totals.installs;
  const deviceRows = platforms.filter((p) => p.installs > 0);
  const deviceTop = Math.max(1, ...platforms.map((p) => p.installs));

  return (
    <div className="dash stats-screen">
      <div className="dash-head">
        <h1 className="dash-h1">الإحصائيات</h1>
        <span className="dash-date">{chosen.phrase}</span>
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
          <div className="stats-tiles">
            <StatTile
              label="إجمالي التثبيت"
              value={totals.installs}
              sub={`${chosen.phrase}: ${fmt(window.installs)}`}
            />
            <StatTile
              label="إجمالي الزيارات"
              value={totals.visits}
              sub={`${chosen.phrase}: ${fmt(window.visits)}`}
            />
            <StatTile
              label="إجمالي الزوار المختلفين"
              value={totals.visitors}
              sub={`${chosen.phrase}: ${fmt(window.visitors)}`}
            />
          </div>

          <div className="dash-grid">
            <div className="dash-main">
              <div className="dash-card">
                <div className="dash-card-head">الزيارات والتثبيت</div>
                {/* The period changes the line and the period figures; the totals above stay as
                    they are. */}
                <div className="stats-chips" role="group" aria-label="مدة الرسم">
                  {PERIODS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      className={p.days === period ? 'dash-chip on' : 'dash-chip'}
                      aria-pressed={p.days === period}
                      onClick={() => setPeriod(p.days)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="stats-legend">
                  <span><i className="stats-key bar" aria-hidden="true" />زيارات</span>
                  <span><i className="stats-key dot" aria-hidden="true" />تثبيت</span>
                </div>
                <Chart days={shown} />
              </div>
            </div>

            <aside className="dash-side">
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
                <div className="dash-card-head">نظرة سريعة</div>
                <div className="dash-stats">
                  <div><b>{fmt(totals.visitsToday)}</b><span>زيارة اليوم</span></div>
                  <div><b>{fmt(totals.installsToday)}</b><span>تثبيت اليوم</span></div>
                </div>
                <p className="muted stats-note">
                  الإجمالي في الأعلى من أول يوم ولا يتغير مع المدة المختارة، والمدة تؤثر في الرسم والأرقام التي تحته.
                  ويُحسب التثبيت مرة واحدة لكل جهاز، والزائر مرة واحدة مهما تكرّرت زياراته.
                </p>
                {lastInstallAt && (
                  <p className="muted stats-note">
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
