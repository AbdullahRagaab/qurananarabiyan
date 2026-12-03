import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const nodemailer = require('nodemailer');

let transport = null;
let tried = false;

export function mailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransport() {
  if (tried) return transport;
  tried = true;
  if (!mailConfigured()) {
    console.warn('[mail] SMTP is not configured - emails will be skipped');
    return null;
  }
  const port = Number(process.env.SMTP_PORT || 587);
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
  return transport;
}

export function mailFrom() {
  const name = process.env.MAIL_FROM_NAME || 'أكاديمية القرآن';
  const addr = process.env.MAIL_FROM || process.env.SMTP_USER || '';
  return `"${name}" <${addr}>`;
}

export async function sendMail({ to, subject, html, text, replyTo }) {
  const t = getTransport();
  if (!t) return { ok: false, skipped: true, reason: 'smtp-not-configured' };
  try {
    const info = await t.sendMail({
      from: mailFrom(),
      to,
      subject,
      html,
      text: text || undefined,
      replyTo: replyTo || process.env.MAIL_REPLY_TO || undefined,
    });
    return { ok: true, messageId: info.messageId };
  } catch (e) {
    console.error('[mail] send failed:', e.message);
    return { ok: false, error: e.message };
  }
}
