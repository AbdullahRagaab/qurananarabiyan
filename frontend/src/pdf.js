// Saves one element as a real PDF file. The page is drawn by the browser itself, so Arabic
// comes out shaped and connected exactly as on screen, and nothing goes to a server.
// The libraries are loaded only when someone actually asks for a PDF.
const LIGHT_VARS = [
  '--surface:#ffffff',
  '--text:#1f2937',
  '--muted:#5f6772',
  '--border:#e5e7eb',
  '--heading:#14532d',
  '--green:#14532d',
  '--badge-bg:#eef2f0',
].join(';');

function cleanup(node) {
  node.querySelectorAll('.no-pdf').forEach((n) => n.remove());
  node.querySelectorAll('button, a.btn').forEach((b) => {
    if (b.tagName === 'BUTTON' || b.tagName === 'A') b.remove();
  });
  node.querySelectorAll('.no-print').forEach((n) => n.remove());
  return node;
}

export async function saveElementAsPdf(el, filename) {
  if (!el) throw new Error('لا يوجد تقرير للحفظ');
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);

  // The PDF is always light, even when the app is in dark mode, so it reads on paper.
  const holder = document.createElement('div');
  holder.className = 'pdf-export';
  holder.setAttribute('style', `position:fixed;left:-10000px;top:0;width:720px;background:#ffffff;padding:28px;color:#1f2937;${LIGHT_VARS}`);
  const clone = cleanup(el.cloneNode(true));
  clone.style.background = '#ffffff';
  holder.appendChild(clone);
  document.body.appendChild(holder);
  let canvas;
  try {
    canvas = await html2canvas(clone, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true });
  } finally {
    holder.remove();
  }

  const A4W = 595.28;
  const A4H = 841.89;
  const margin = 24;
  const shortH = (canvas.height / canvas.width) * (A4W - margin * 2) + margin * 2;
  // A short report gets a page the size of its own content instead of an A4 sheet with a big
  // empty bottom; anything longer is cut across normal A4 pages.
  const singlePage = shortH <= A4H;
  const pdf = singlePage
    ? new jsPDF({ orientation: 'l', unit: 'pt', format: [A4W, shortH] })
    : new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;
  const ratio = usableW / canvas.width; // points per pixel
  const sliceH = Math.max(1, Math.floor(usableH / ratio));

  let y = 0;
  let page = 0;
  while (y < canvas.height) {
    const h = Math.min(sliceH, canvas.height - y);
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = h;
    const ctx = slice.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slice.width, h);
    ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (page > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, usableW, h * ratio);
    y += h;
    page += 1;
  }
  pdf.save(filename || 'report.pdf');
  return page;
}

export function pdfFileName(name, month) {
  const safe = String(name || 'تقرير').replace(/[\\/:*?"<>|]/g, ' ').trim();
  return month ? `تقرير-${safe}-${month}.pdf` : `تقرير-${safe}.pdf`;
}
