import Setting from '../models/Setting.js';

// Plan prices live in the database (admin can edit them) with an env fallback.
export async function getPlanPrices() {
  try {
    const doc = await Setting.findOne({ key: 'planPrices' }).lean();
    if (doc && doc.value && typeof doc.value === 'object') return doc.value;
  } catch {
    /* ignore - fall through to env */
  }
  const raw = process.env.PLAN_PRICES;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      /* ignore bad env */
    }
  }
  return {};
}

export async function setPlanPrices(prices) {
  const clean = {};
  for (const [plan, price] of Object.entries(prices || {})) {
    const n = Number(price);
    if (plan && Number.isFinite(n) && n > 0) clean[String(plan).trim()] = n;
  }
  await Setting.findOneAndUpdate({ key: 'planPrices' }, { value: clean }, { upsert: true });
  return clean;
}

export function expectedForPlan(prices, plan) {
  if (!prices || !plan) return null;
  const n = Number(prices[plan]);
  return Number.isFinite(n) && n > 0 ? n : null;
}
