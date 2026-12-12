import { useEffect, useRef, useState } from 'react';

// One short line that says what just happened, in the app's own words instead of leaving the
// admin to guess whether the tap landed. Stacked, auto-dismissed, tapped to close.
let push = null;
let seq = 0;

export function toast(message, opts = {}) {
  if (!push) return;
  push({ id: (seq += 1), message, type: opts.type || 'success', ms: opts.ms || 3400 });
}

export default function ToastHost() {
  const [items, setItems] = useState([]);
  const timers = useRef(new Map());

  useEffect(() => {
    const map = timers.current;
    push = (item) => {
      setItems((list) => [...list.slice(-2), item]);
      const t = setTimeout(() => {
        setItems((list) => list.filter((x) => x.id !== item.id));
        map.delete(item.id);
      }, item.ms);
      map.set(item.id, t);
    };
    return () => {
      push = null;
      map.forEach(clearTimeout);
      map.clear();
    };
  }, []);

  const close = (id) => {
    const t = timers.current.get(id);
    if (t) {
      clearTimeout(t);
      timers.current.delete(id);
    }
    setItems((list) => list.filter((x) => x.id !== id));
  };

  if (!items.length) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`toast toast-${it.type}`}
          onClick={() => close(it.id)}
          title="إغلاق"
        >
          <span className="toast-dot" aria-hidden="true" />
          <span className="toast-text">{it.message}</span>
        </button>
      ))}
    </div>
  );
}
