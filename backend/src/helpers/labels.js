export const methodAr = { vodafone_cash: 'فودافون كاش', instapay: 'إنستاباي' };

export const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

// 'YYYY-MM' -> 'ديسمبر ٢٠٢٦' style Arabic month label.
export function monthAr(month) {
  const m = String(month || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return String(month || '');
  const name = MONTHS_AR[Number(m[2]) - 1] || m[2];
  return `${name} ${m[1]}`;
}
