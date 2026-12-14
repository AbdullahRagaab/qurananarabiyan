const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const arDigits = (v) => String(v).replace(/\d/g, (d) => AR_DIGITS[d]);

// Arabic count agreement: 1, 2, 3-10 and 11+ each take a different form of the noun.
// Pass [one, two, few, many]; few and many already carry the number.
export function arCount(n, [one, two, few, many]) {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${arDigits(n)} ${n >= 3 && n <= 10 ? few : many}`;
}

export const sessionStatusAr = { scheduled: 'مجدولة', done: 'تمت', cancelled: 'ملغية' };
export const subStatusAr = { pending: 'قيد المراجعة', partial: 'مدفوع جزئيًا', confirmed: 'مؤكد', rejected: 'مرفوض', void: 'مؤرشف' };
export const methodAr = { vodafone_cash: 'فودافون كاش', instapay: 'إنستاباي' };
export const progressTypeAr = { hifz: 'حفظ', revision: 'مراجعة', tajweed: 'تجويد', attendance: 'حضور' };

export function fmtDate(d) {
  if (!d) return '';
  try {
    return new Date(d + 'T00:00:00').toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return d;
  }
}

export function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${arDigits(h12)}:${arDigits(String(m).padStart(2, '0'))} ${suffix}`;
}

// A moment as a clock time on the reader's own phone: «٦:٠٤ م».
export function fmtClock(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
}

export function fmtDateTime(v) {
  if (!v) return '-';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

// "2026-12" -> "ديسمبر 2026" (a raw 2026-12 flips to 12-2026 in right-to-left text).
export function fmtMonth(m) {
  const v = String(m || '');
  const hit = /^(\d{4})-(\d{2})$/.exec(v);
  if (!hit) return v;
  const idx = Number(hit[2]) - 1;
  return `${MONTHS_AR[idx] || hit[2]} ${arDigits(hit[1])}`;
}

// Today's date on the device, as YYYY-MM-DD (the UTC version is yesterday for the first hours after midnight).
export function todayLocal() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Shrinks a receipt photo in the browser before upload, so screenshots stay small
// (Cloudinary free tier + a fast upload on mobile data).
export function compressImage(file, { maxSize = 1400, quality = 0.72 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّرت قراءة الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('الصورة غير صالحة'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({ dataUrl, width: w, height: h, bytes: Math.round((dataUrl.length * 3) / 4) });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
