import { useEffect, useRef } from 'react';

// The surah band, set the way the printed mushaf sets its header: one full-width ornamental band
// inside the page frame, the surah's name in a cartouche in the middle, and a medallion on each
// side carrying whether the surah is makki or madani and how many ayahs it has. The name is set
// in the heavier calligraphic face the print gives a surah name; the medallion labels stay in the
// page's own font. Nothing is filled or tinted: the band is drawn, not coloured.

const W = 370;
const H = 54;

// A small rosette, repeated across the ornamental panels the way the print fills its band.
function rosette(x, y, i) {
  return (
    <g key={`r${i}`} opacity="0.7">
      <circle cx={x} cy={y} r="2.1" fill="none" stroke="var(--mpage-frame, #8a6b2f)" strokeWidth="0.6" />
      <circle cx={x} cy={y} r="0.8" fill="var(--mpage-frame, #8a6b2f)" />
      <g fill="var(--mpage-frame, #8a6b2f)">
        <circle cx={x} cy={y - 3.4} r="0.55" />
        <circle cx={x} cy={y + 3.4} r="0.55" />
        <circle cx={x - 3.4} cy={y} r="0.55" />
        <circle cx={x + 3.4} cy={y} r="0.55" />
      </g>
    </g>
  );
}

function panel(x0, x1, key) {
  const out = [];
  for (let x = x0 + 5; x <= x1 - 4; x += 10) {
    out.push(rosette(x, 19, `${key}a${x}`));
    out.push(rosette(x, 35, `${key}b${x}`));
  }
  return <g key={key}>{out}</g>;
}

// Fit a piece of the band inside its frame by its measured ink, not by its type size: the name
// inside the cartouche, and each medallion label inside its medallion. Amiri and the print's own
// face both paint well above and below the line box, so a size that looks right on paper can run
// over the frame on screen.
function fitByInk(el, maxW, maxH) {
  if (!el) return;
  const fam = getComputedStyle(el).fontFamily;
  const txt = el.textContent;
  const c = document.createElement('canvas').getContext('2d');
  const ink = (size) => {
    c.font = `${size}px ${fam}`;
    const m = c.measureText(txt);
    return {
      w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
      h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
    };
  };
  const base = ink(100);
  if (!base.w || !base.h) return;
  el.style.fontSize = Math.round(Math.min((maxW / base.w) * 100, (maxH / base.h) * 100) * 100) / 100 + 'px';
}

export default function SurahBand({ name, place, ayahs }) {
  const gold = 'var(--mpage-frame, #8a6b2f)';
  const pale = 'var(--mpage-band-gold, #c3a24a)';
  const nameRef = useRef(null);
  const medARef = useRef(null);
  const medBRef = useRef(null);

  // Fitted against the band's own width, so the same band holds at every page size.
  useEffect(() => {
    const band = nameRef.current && nameRef.current.parentElement;
    if (!band) return undefined;
    // Measured again whenever the band changes size: on the first paint it can still be zero
    // wide, and a name fitted to nothing is a name that spills out of its cartouche.
    const run = () => {
      const w = band.getBoundingClientRect().width;
      if (!w) return;
      const k = w / 370;
      // Both axes come from the band as it is actually laid out: the band's height is the page's
      // row pitch now, not a fixed fraction of its width, so a name fitted only to the width
      // grew taller than the cartouche and spilled over its border.
      const h = band.getBoundingClientRect().height;
      const ky = h / H;
      fitByInk(nameRef.current, 112 * k, 26 * ky);
      fitByInk(medARef.current, 40 * k, 17 * ky);
      fitByInk(medBRef.current, 40 * k, 17 * ky);
    };
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(run); ro.observe(band); }
    // The face must be on the device before it is measured: a canvas that measures before the
    // font lands measures the fallback, and the fallback's ink is far taller than this one's.
    run();
    if (document.fonts && document.fonts.load) {
      document.fonts.load(`40px 'KFGQPC HAFS'`).then(run).catch(() => {});
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
    return () => { if (ro) ro.disconnect(); };
  }, [name, place, ayahs]);
  return (
    <div className="mpage-band">
      <svg className="band-frame" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <rect x="0.5" y="0.5" width={W - 1} height={H - 1} fill="none" stroke={gold} strokeWidth="1" />
        <rect x="3" y="3" width={W - 6} height={H - 6} fill="none" stroke={pale} strokeWidth="0.7" />
        {panel(5, 15, 'l')}
        {panel(70, 116, 'lm')}
        {panel(254, 300, 'rm')}
        {panel(355, 365, 'r')}
        {/* the cartouche: a stepped frame in the middle, holding the name */}
        <path
          d={`M118 6 H${W - 118} V11 H${W - 112} V${H - 11} H${W - 118} V${H - 6} H118 V${H - 11} H112 V11 H118 Z`}
          fill="none" stroke={gold} strokeWidth="1.1"
        />
        <path
          d={`M121 9 H${W - 121} V13 H${W - 117} V${H - 13} H${W - 121} V${H - 9} H121 V${H - 13} H117 V13 H121 Z`}
          fill="none" stroke={pale} strokeWidth="0.55"
        />
        {/* a medallion each side */}
        <g stroke={gold} strokeWidth="1" fill="none">
          <path d="M24 13 h36 l6 7 v14 l-6 7 h-36 l-6 -7 v-14 z" />
          <path d={`M${W - 24} 13 h-36 l-6 7 v14 l6 7 h36 l6 -7 v-14 z`} />
        </g>
        <g stroke={pale} strokeWidth="0.5" fill="none">
          <path d="M27 16 h30 l5 5.5 v11 l-5 5.5 h-30 l-5 -5.5 v-11 z" />
          <path d={`M${W - 27} 16 h-30 l-5 5.5 v11 l5 5.5 h30 l5 -5.5 v-11 z`} />
        </g>
      </svg>
      <span className="band-name" ref={nameRef}>سُورَةُ {name}</span>
      <span className="band-med band-med-a" ref={medARef}>{ayahs}</span>
      <span className="band-med band-med-b" ref={medBRef}>{place}</span>
    </div>
  );
}
