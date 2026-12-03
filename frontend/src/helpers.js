export const sessionStatusAr = { scheduled: 'مجدولة', done: 'تمت', cancelled: 'ملغية' };
export const subStatusAr = { pending: 'قيد المراجعة', confirmed: 'مؤكد', rejected: 'مرفوض' };
export const methodAr = { vodafone_cash: 'فودافون كاش', instapay: 'انستاباي' };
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
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Build a WhatsApp chat link with a prefilled reminder message.
export function waLink(phone, message) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = '20' + digits.slice(1);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
