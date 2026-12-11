// CRM quotes: totals and edit rules, pure so the server and the app compute the same numbers.
// A line is { qty, price, discount (percent), vat ('exempt' or a percent) }. Each line is rounded to 2 decimals.
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function lineTotals(l) {
  const qty = Number(l.qty) || 0;
  const price = Number(l.price) || 0;
  const disc = Math.min(Math.max(Number(l.discount) || 0, 0), 100);
  const net = r2(qty * price * (1 - disc / 100));
  const rate = l.vat === 'exempt' || l.vat === undefined || l.vat === null || l.vat === '' ? 0 : Number(l.vat) || 0;
  return { net, vat: r2(net * (rate / 100)) };
}

export function quoteTotals(lines = []) {
  let net = 0;
  let vat = 0;
  for (const l of lines) {
    const t = lineTotals(l);
    net += t.net;
    vat += t.vat;
  }
  net = r2(net);
  vat = r2(vat);
  return { net, vat, total: r2(net + vat) };
}

/** Problems with the lines of a quote (empty list = fine). A draft may still be empty or have a zero quantity while it is being filled in. */
export function quoteProblems(lines, { draft = false } = {}) {
  if (!Array.isArray(lines)) return ['lines'];
  if (!lines.length) return draft ? [] : ['lines'];
  const bad = [];
  lines.forEach((l, i) => {
    if (draft ? !(Number(l.qty) >= 0) : !(Number(l.qty) > 0)) bad.push(`lines.${i}.qty`);
    if (!(Number(l.price) >= 0)) bad.push(`lines.${i}.price`);
    const d = Number(l.discount) || 0;
    if (d < 0 || d > 100) bad.push(`lines.${i}.discount`);
  });
  return bad;
}

/** Deal dates: a deal is never won in the future; moving out of Won restores the planned date */
export function moveDeal(deal, stage, today) {
  if (deal.stage === stage) return deal;
  if (stage === 'won') return { ...deal, stage, close: today, prevClose: deal.close };
  if (deal.stage === 'won' && deal.prevClose) {
    const { prevClose, ...rest } = deal;
    return { ...rest, stage, close: prevClose };
  }
  return { ...deal, stage };
}
