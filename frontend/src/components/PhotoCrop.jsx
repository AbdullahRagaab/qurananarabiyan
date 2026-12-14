import { useEffect, useRef, useState } from 'react';

// Square crop with drag + zoom, shown inside the same circle the avatar uses,
// so the teacher can centre his face and shoulders before saving.
const STAGE = 260; // on-screen circle, px
const OUT = 400; // saved square, px

export default function PhotoCrop({ file, title = 'اضبط الصورة', onCancel, onSave }) {
  const [src, setSrc] = useState('');
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const drag = useRef(null);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setSrc(url);
    const im = new Image();
    im.onload = () => {
      setNat({ w: im.width, h: im.height });
      setZoom(1);
      setOff({ x: 0, y: 0 });
    };
    im.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const base = nat.w && nat.h ? Math.max(STAGE / nat.w, STAGE / nat.h) : 1;
  const s = base * zoom;
  const dispW = nat.w * s;
  const dispH = nat.h * s;

  function clamp(o, dw = dispW, dh = dispH) {
    const mx = Math.max(0, (dw - STAGE) / 2);
    const my = Math.max(0, (dh - STAGE) / 2);
    return { x: Math.max(-mx, Math.min(mx, o.x)), y: Math.max(-my, Math.min(my, o.y)) };
  }

  // Shrinking the zoom can leave the picture off the edge: pull it back.
  useEffect(() => {
    setOff((o) => clamp(o));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, nat.w, nat.h]);

  function down(e) {
    drag.current = { sx: e.clientX, sy: e.clientY, ox: off.x, oy: off.y };
    if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e) {
    const d = drag.current;
    if (!d) return;
    setOff(clamp({ x: d.ox + (e.clientX - d.sx), y: d.oy + (e.clientY - d.sy) }));
  }

  function up() {
    drag.current = null;
  }

  async function save() {
    if (!src) return;
    setBusy(true);
    try {
      const im = new Image();
      im.src = src;
      if (im.decode) await im.decode();
      const canvas = document.createElement('canvas');
      canvas.width = OUT;
      canvas.height = OUT;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, OUT, OUT);
      const sx = nat.w / 2 - (STAGE / 2 + off.x) / s;
      const sy = nat.h / 2 - (STAGE / 2 + off.y) / s;
      const side = STAGE / s;
      ctx.drawImage(im, sx, sy, side, side, 0, 0, OUT, OUT);
      onSave(canvas.toDataURL('image/jpeg', 0.82));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog">
      <div className="modal crop-modal">
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn small" onClick={onCancel}>إغلاق</button>
        </div>
        <div
          className="crop-stage"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
        >
          {src && (
            <img
              src={src}
              alt=""
              draggable={false}
              style={{
                position: 'absolute',
                left: (STAGE - dispW) / 2,
                top: (STAGE - dispH) / 2,
                width: dispW,
                height: dispH,
                transform: `translate(${off.x}px, ${off.y}px)`,
              }}
            />
          )}
        </div>
        <label className="crop-zoom">
          تكبير
          <input
            type="range"
            min="1"
            max="3"
            step="0.01"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <p className="muted small-note">اسحب الصورة بإيدك وظبط التكبير لحد ما الوش والكتفين يبانوا جوّه الدايرة.</p>
        <div className="btn-row">
          <button className="btn primary" onClick={save} disabled={busy || !src}>{busy ? '...' : 'حفظ الصورة'}</button>
          <button className="btn" onClick={onCancel}>إلغاء</button>
        </div>
      </div>
    </div>
  );
}
