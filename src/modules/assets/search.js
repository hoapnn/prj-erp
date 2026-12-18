// Asset search: code, name, serial, brand and model, holder, vendor, PO and bill numbers (accents ignored).
import { stripAccents } from '../../platform/clock';

const norm = (x) => stripAccents(String(x || '').toLowerCase());
export function searchAssets(assets, subs, q, nameOf = (x) => x) {
  const s = norm(q.trim());
  if (s.length < 2) return [];
  const words = s.split(/\s+/).filter(Boolean);
  const hit = (hay) => words.every((w) => hay.includes(w));
  const a = assets.filter((x) => hit(norm([x.code, x.name, x.serial, x.brand, x.model, nameOf(x.holder), x.vendorName, x.po, x.bill, x.location].join(' ')))).map((x) => ({ type: 'asset', x }));
  const b = subs.filter((x) => hit(norm([x.code, x.name, x.plan, x.vendorName, x.po, x.bill].join(' ')))).map((x) => ({ type: 'sub', x }));
  return [...a, ...b].sort((p, q2) => (norm(p.x.code).includes(s) ? -1 : 0) - (norm(q2.x.code).includes(s) ? -1 : 0));
}
