// Marketing rules (pure, unit tested): lead scoring, segments, consent-safe audiences, funnel, CPL / ROI, attribution and A/B.

/** score = sum of the rules a lead meets; rule: { field, op, value, points } */
export function leadScore(lead, rules) {
  return rules.reduce((s, r) => (test(lead[r.field], r.op, r.value) ? s + Number(r.points) : s), 0);
}

export function test(v, op, ref) {
  if (op === '=') return String(v) === String(ref);
  if (op === '!=') return String(v) !== String(ref);
  if (op === '>=') return Number(v) >= Number(ref);
  if (op === '<=') return Number(v) <= Number(ref);
  if (op === 'in') return String(ref).split(',').map((x) => x.trim()).includes(String(v));
  if (op === 'has') return String(v || '').toLowerCase().includes(String(ref).toLowerCase());
  return false;
}

/** a segment is a list of conditions that must all hold */
export const inSegment = (lead, seg) => seg.rules.every((r) => test(lead[r.field], r.op, r.value));

/** who can be mailed: matches the segment, has consent and has not unsubscribed */
export const audience = (leads, seg) => leads.filter((l) => l.consent && !l.unsubscribed && (!seg || inSegment(l, seg)));

export const grade = (score, mql = 60) => (score >= mql ? 'hot' : score >= mql / 2 ? 'warm' : 'cold');

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
export function funnel(c) {
  return { openRate: pct(c.opens, c.sent), clickRate: pct(c.clicks, c.sent), ctor: pct(c.clicks, c.opens), leadRate: pct(c.leads, c.clicks) };
}

/** cost per lead, return on investment (revenue − spend) / spend in % */
export const cpl = (c) => (c.leads ? Math.round(c.spend / c.leads) : null);
export const roi = (c) => (c.spend ? Math.round(((c.revenue - c.spend) / c.spend) * 100) : null);

/**
 * Split an order's revenue over the campaigns that touched the customer.
 * model 'first' / 'last' gives it all to one touch; 'linear' splits equally.
 */
export function attribute(touches, revenue, model = 'linear') {
  if (!touches.length) return {};
  const pick = model === 'first' ? [touches[0]] : model === 'last' ? [touches[touches.length - 1]] : touches;
  const out = {};
  for (const t of pick) out[t] = (out[t] || 0) + revenue / pick.length;
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Math.round(v)]));
}

/** A/B on conversion: two-proportion z-test, winner when |z| >= 1.96 (95%) */
export function abTest(a, b) {
  const p1 = a.conv / a.n;
  const p2 = b.conv / b.n;
  const p = (a.conv + b.conv) / (a.n + b.n);
  const se = Math.sqrt(p * (1 - p) * (1 / a.n + 1 / b.n));
  const z = se ? (p2 - p1) / se : 0;
  return { z: Math.round(z * 100) / 100, winner: Math.abs(z) >= 1.96 ? (z > 0 ? 'B' : 'A') : null };
}

/** deterministic result of sending to `n` people on a channel (demo stand-in for the mail / Zalo provider) */
const RATES = { email: [0.32, 0.07, 0.2], zalo: [0.55, 0.12, 0.25], sms: [0.9, 0.04, 0.1], event: [1, 0.5, 0.3] };
export function simulate(channel, n) {
  const [o, c, l] = RATES[channel] || RATES.email;
  const opens = Math.round(n * o);
  const clicks = Math.round(n * c);
  return { sent: n, opens, clicks, leads: Math.round(clicks * l) };
}
