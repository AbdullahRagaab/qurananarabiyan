// Verifies that a data URL really is a raster image by looking at its first bytes.
// The declared type and the file name are not trusted: anything that is not a real
// JPEG/PNG/WebP is refused, so an SVG (which can carry script) never gets stored or
// served back.
const SIGNATURES = [
  { mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  {
    mime: 'image/webp',
    test: (b) => b.slice(0, 4).toString('ascii') === 'RIFF' && b.slice(8, 12).toString('ascii') === 'WEBP',
  },
];

export function readImage(dataUrl, { maxBytes = 3 * 1024 * 1024 } = {}) {
  const m = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || ''));
  if (!m) return { ok: false, reason: 'not-a-data-url' };
  const buffer = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buffer.length) return { ok: false, reason: 'empty' };
  if (buffer.length > maxBytes) return { ok: false, reason: 'too-big' };
  const hit = SIGNATURES.find((s) => s.test(buffer));
  if (!hit) return { ok: false, reason: 'not-a-raster-image' };
  return { ok: true, mime: hit.mime, bytes: buffer.length, buffer };
}
