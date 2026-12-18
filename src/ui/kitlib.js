// Pure helpers shared by the record-keeping modules (Production, Quality, Maintenance, Service, ...).
export const upsertIn = (list = [], x) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? { ...y, ...x } : y)) : [x, ...list]);
export const patchIn = (list = [], id, p) => list.map((x) => (x.id === id ? { ...x, ...p } : x));
export const removeIn = (list = [], id) => list.filter((x) => x.id !== id);
export const uid = (p = 'x') => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Next document number: prefix + running number one above the highest already used ("MO-0007" → "MO-0008"). */
export function nextNumber(list = [], prefix, key = 'number', pad = 4) {
  let max = 0;
  for (const x of list) {
    const m = String(x?.[key] ?? '').match(/(\d+)$/);
    if (m && String(x[key]).startsWith(prefix)) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}

export const sum = (xs, f = (x) => x) => xs.reduce((s, x) => s + (Number(f(x)) || 0), 0);
export const round = (n, d = 2) => Math.round((Number(n) || 0) * 10 ** d) / 10 ** d;
export const pct = (a, b, d = 1) => (b ? round((a / b) * 100, d) : 0);
export const groupBy = (xs, f) => xs.reduce((m, x) => ((m[f(x)] ||= []).push(x), m), {});
