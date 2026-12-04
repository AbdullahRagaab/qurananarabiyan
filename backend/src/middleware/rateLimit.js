// Tiny in-memory rate limiter (no extra dependency). Good enough for one free instance.
const buckets = new Map();

export function rateLimit({ windowMs, max, key, message }) {
  return (req, res, next) => {
    const k = `${key(req)}`;
    const now = Date.now();
    const b = buckets.get(k);
    if (!b || b.reset < now) {
      buckets.set(k, { count: 1, reset: now + windowMs });
      return next();
    }
    b.count += 1;
    if (b.count > max) {
      res.set('Retry-After', String(Math.ceil((b.reset - now) / 1000)));
      return res.status(429).json({ message: message || 'محاولات كثيرة، حاول بعد قليل' });
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
}, 10 * 60 * 1000).unref();
