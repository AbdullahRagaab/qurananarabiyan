import { useState } from 'react';
import { defaultReciter, lastReciter, playSurah, toggle, usePlayer } from '../player';

// Plays the surah in the reciter the reader picked last (القراء), and stops it again: the same
// button follows the player, so it can always end the recitation it started.
export default function PlaySurah({ n, className = 'icon-btn', children = '\u25b6', label, title, stopLabel = '\u23f8 إيقاف التلاوة', resumeLabel = '\u25b6 استكمال التلاوة' }) {
  const [busy, setBusy] = useState(false);
  const p = usePlayer();
  const mine = !!p.reciter && p.open && p.surah === n;
  const playing = mine && p.playing;
  async function go(e) {
    e.preventDefault();
    e.stopPropagation();
    if (mine) { toggle(); return; }
    if (busy) return;
    setBusy(true);
    try {
      const reciter = lastReciter() || (await defaultReciter());
      await playSurah(reciter, n);
    } finally {
      setBusy(false);
    }
  }
  const aria = mine ? (playing ? 'إيقاف التلاوة' : 'استكمال التلاوة') : (title || 'تشغيل التلاوة');
  let content;
  if (busy || (mine && p.loading)) content = '\u2026';
  else if (!mine) content = label || children;
  else if (playing) content = label ? stopLabel : '\u23f8';
  else content = label ? resumeLabel : '\u25b6';
  return (
    <button type="button" className={className} aria-label={aria} title={aria} onClick={go}>
      {content}
    </button>
  );
}
