import { useEffect, useRef } from 'react';
import { clock, closePlayer, seek, step, toggle, usePlayer, useSurahNames } from '../player';

// The mini player: it lives above the bottom bar, never over it, and keeps playing while
// the student moves between screens.
export default function PlayerBar() {
  const p = usePlayer();
  const names = useSurahNames();
  const open = p.open && !!p.reciter;
  const barRef = useRef(null);

  useEffect(() => {
    if (open) document.body.classList.add('qa-has-player');
    else document.body.classList.remove('qa-has-player');
    return () => document.body.classList.remove('qa-has-player');
  }, [open]);

  // On a phone the strip is often taller than the base --player-h rule (a title wraps, a
  // message appears), and the page has to reserve that real height so the last thing on it
  // never ends up behind the player. A wide window keeps its own layout untouched.
  useEffect(() => {
    const el = barRef.current;
    const root = document.documentElement;
    if (!open || !el) return undefined;
    const set = () => {
      if (!window.matchMedia('(max-width: 767px)').matches) { root.style.removeProperty('--player-h'); return; }
      root.style.setProperty('--player-h', Math.round(el.getBoundingClientRect().height) + 'px');
    };
    set();
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(set); ro.observe(el); }
    window.addEventListener('resize', set);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', set);
      root.style.removeProperty('--player-h');
    };
  }, [open]);

  if (!open) return null;
  const surah = names && names.find((s) => s.i === p.surah);
  return (
    <div className="player-bar" role="region" aria-label="مشغل التلاوة" ref={barRef}>
      <div className="player-row">
        <button type="button" className="player-btn" aria-label="السورة السابقة" onClick={() => step(-1)}>⏮</button>
        <button type="button" className="player-btn main" aria-label={p.playing ? 'إيقاف مؤقت' : 'تشغيل'} onClick={toggle}>
          {p.loading ? '…' : p.playing ? '⏸' : '▶'}
        </button>
        <button type="button" className="player-btn" aria-label="السورة التالية" onClick={() => step(1)}>⏭</button>
        <div className="player-meta">
          <div className="player-title">سورة {surah ? surah.name : p.surah}</div>
          <div className="player-sub">{p.reciter.n}{p.cached ? ' - محفوظة على جهازك' : ''}</div>
        </div>
        <button type="button" className="player-btn" aria-label="إغلاق المشغل" onClick={closePlayer}>✕</button>
      </div>
      {p.error ? <div className="player-err">{p.error}</div> : (
        <div className="player-seek">
          <span>{clock(p.t)}</span>
          <input
            type="range"
            min="0"
            max={p.dur || 0}
            step="1"
            value={Math.min(p.t, p.dur || 0)}
            aria-label="موضع التلاوة"
            onChange={(e) => seek(e.target.value)}
          />
          <span>{clock(p.dur)}</span>
        </div>
      )}
    </div>
  );
}
