// One page of the printed mushaf, assembled on the server from Quran Foundation content.
// The browser asks for a page; this function holds the credentials and does the reading.
import { pageData } from './_qf.mjs';

export default async function handler(req, res) {
  const n = Number(new URL(req.url, 'http://x').searchParams.get('n'));
  if (!Number.isInteger(n) || n < 1 || n > 604) {
    res.status(400).json({ error: 'bad_page' });
    return;
  }
  try {
    const d = await pageData(n);
    // A page changes only when their content changes, which is rare; the CDN may hold it for an
    // hour and serve the stale copy while it refreshes.
    res.setHeader('cache-control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json(d);
  } catch (e) {
    res.setHeader('cache-control', 'no-store');
    // No secret in here: only what failed, so a broken deploy says why.
    res.status(503).json({ error: 'unavailable', reason: String(e && e.message || e).slice(0, 120) });
  }
}
