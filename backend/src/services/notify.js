import PushSubscription from '../models/PushSubscription.js';
import { sendMail } from '../config/mailer.js';
import { sendPush } from '../config/push.js';

export function siteUrl(path = '/') {
  const base = (process.env.PUBLIC_SITE_URL || 'https://qurananarabiyan.vercel.app').replace(/\/$/, '');
  return base + path;
}

export function emailShell({ title, intro, rows = [], ctaUrl, ctaText }) {
  const rowsHtml = rows
    .map(
      (r) =>
        `<tr><td style="padding:6px 0;color:#6b7280;font-size:13px">${r.label}</td>` +
        `<td style="padding:6px 0;color:#111827;font-size:14px;font-weight:600">${r.value}</td></tr>`
    )
    .join('');
  const cta = ctaUrl
    ? `<p style="margin:22px 0 0"><a href="${ctaUrl}" style="background:#14532d;color:#fff;text-decoration:none;padding:11px 22px;border-radius:8px;display:inline-block;font-weight:700">${ctaText || 'فتح الموقع'}</a></p>`
    : '';
  return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#f4f6f4;padding:24px">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;border:1px solid #e5e7eb">
    <h2 style="margin:0 0 6px;color:#14532d;font-size:20px">${title}</h2>
    <p style="margin:0 0 14px;color:#374151;font-size:14px;line-height:1.7">${intro || ''}</p>
    ${rowsHtml ? `<table style="width:100%;border-collapse:collapse">${rowsHtml}</table>` : ''}
    ${cta}
    <p style="margin:22px 0 0;color:#9ca3af;font-size:12px">قرآناً عربياً</p>
  </div>
</div>`;
}

// Sends a push notification to every device the user registered, plus an email
// (unless the user turned email notifications off). Never throws.
// `channels` lets a caller send one channel only, so a loop that walks the channels
// one by one does not send the same message twice.
export async function notifyUser(user, { title, body, url, emailSubject, emailHtml, tag, channels }) {
  const result = { push: 0, pushFailed: 0, pushSkipped: 0, email: 'skipped' };
  if (!user) return result;
  const wantPush = !Array.isArray(channels) || channels.includes('push');
  const wantEmail = !Array.isArray(channels) || channels.includes('email');
  const link = url ? siteUrl(url) : siteUrl('/');
  if (wantPush) try {
    const subs = await PushSubscription.find({ user: user._id });
    for (const s of subs) {
      const r = await sendPush(
        { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } },
        { title, body, url: link, tag: tag || undefined }
      );
      if (r.ok) result.push += 1;
      else if (r.skipped) result.pushSkipped += 1;
      else {
        result.pushFailed += 1;
        if (r.statusCode === 404 || r.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id });
      }
    }
  } catch (e) {
    console.error('[notify] push error:', e.message);
  }
  if (wantEmail && user.email && user.emailNotifications !== false) {
    const mail = await sendMail({
      to: user.email,
      subject: emailSubject || title,
      html: emailHtml || emailShell({ title, intro: body, ctaUrl: link }),
    });
    result.email = mail.ok ? 'sent' : mail.skipped ? 'skipped' : 'failed';
  }
  return result;
}
