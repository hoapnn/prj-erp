// Pure line-item maths shared by every document with lines (sales orders, invoices, purchase orders).
// No React here, so unit tests and a future backend can use the same rules.
import { vatRate } from '../platform/data/vn';

/** Net amount of one line: qty × price less the line discount (percent) */
export const lineNet = (l) => (Number(l.qty) || 0) * (Number(l.price) || 0) * (1 - (Number(l.discount) || 0) / 100);

/** Net, VAT and total of a document, with VAT split by rate ('10%', '8%', 'exempt' …) */
export function lineTotals(lines) {
  let net = 0;
  let vat = 0;
  const byRate = {};
  for (const l of lines) {
    const n = lineNet(l);
    const v = n * vatRate(l.vat);
    net += n;
    vat += v;
    const k = l.vat === 'exempt' ? 'exempt' : `${l.vat}%`;
    byRate[k] = (byRate[k] || 0) + v;
  }
  return { net, vat, total: net + vat, byRate };
}
export const linesValid = (lines) => lines.length > 0 && lines.every((l) => String(l.name).trim() && Number(l.qty) > 0 && Number(l.price) >= 0 && Number(l.discount) >= 0 && Number(l.discount) <= 100);
