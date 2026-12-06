// One loading look for the whole app: the app mark, a spinner in the app green, and one
// short line under it. Screens that are lists or cards show skeleton shapes instead, so
// the page keeps its form and does not flash empty then jump.
export function Spinner({ small = false }) {
  return <span className={small ? 'spinner sm' : 'spinner'} aria-hidden="true" />;
}

export default function Loading({ label = 'جارٍ التحميل...', inline = false }) {
  if (inline) {
    return (
      <span className="loading-inline" role="status" aria-live="polite">
        <Spinner small />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <div className="loading-wrap" role="status" aria-live="polite">
      <div className="loading-mark">قرآناً عربياً</div>
      <Spinner />
      <p className="loading-line">{label}</p>
    </div>
  );
}

const line = (w) => <span className="skel-line" style={{ width: w }} />;

export function Skeleton({ variant = 'list', rows = 5, lines = 6 }) {
  if (variant === 'cards') {
    return (
      <div className="skel" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => <div key={i} className="skel-block" />)}
      </div>
    );
  }
  if (variant === 'text') {
    return (
      <div className="skel" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="skel-row tall">
            <span className="skel-lines">
              {Array.from({ length: lines }, (_, j) => line(j === lines - 1 ? '55%' : j % 2 ? '88%' : '100%'))}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="skel" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skel-row">
          <span className="skel-dot" />
          <span className="skel-lines">
            {line('55%')}
            {line('35%')}
          </span>
        </div>
      ))}
    </div>
  );
}
