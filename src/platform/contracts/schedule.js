// Lịch lập hoá đơn định kỳ của hợp đồng bán (hàm thuần, có test). Ngày dạng 'YYYY-MM-DD'; tháng ngắn kẹp về ngày cuối tháng.
const CYCLE_MONTHS = { month: 1, quarter: 3, year: 12 };
const pad = (n) => String(n).padStart(2, '0');
const parse = (d) => { const [y, m, day] = String(d).slice(0, 10).split('-').map(Number); return { y, m, d: day }; };
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 1-12
const fmt = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

/** Cộng n tháng, giữ ngày trong tháng (31/01 + 1 tháng = 28|29/02) */
export function addMonths(date, n) {
  const { y, m, d } = parse(date);
  const t = (y * 12 + (m - 1)) + n;
  const ny = Math.floor(t / 12);
  const nm = (t % 12) + 1;
  return fmt(ny, nm, Math.min(d, dim(ny, nm)));
}
export function addDays(date, n) {
  const { y, m, d } = parse(date);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/**
 * Kỳ lập hoá đơn bắt đầu từ `start`: kết thúc đúng một chu kỳ sau (trừ một ngày), kẹp theo ngày kết thúc hợp đồng.
 * Tính từ ngày bắt đầu hợp đồng để không trôi ngày sau nhiều kỳ.
 * @param {string} contractStart
 * @param {string} cycle
 * @param {number} index
 * @param {string | null} [endDate]
 * @returns {{ start: string, end: string, next: string }} next = ngày bắt đầu kỳ sau
 */
export function billingPeriod(contractStart, cycle, index, endDate = null) {
  const months = CYCLE_MONTHS[cycle];
  if (!months) throw new RangeError(`Chu kỳ không hợp lệ: ${cycle}`);
  const start = addMonths(contractStart, months * index);
  const next = addMonths(contractStart, months * (index + 1));
  let end = addDays(next, -1);
  if (endDate && end > endDate) end = endDate;
  return { start, end, next };
}

/**
 * Các kỳ đã đến hạn lập hoá đơn (ngày bắt đầu kỳ <= asOf, chưa quá ngày kết thúc), kể từ kỳ số `fromIndex`; tối đa `limit` kỳ
 * @param {{ start: string, endDate?: string | null, cycle: string }} c
 * @param {number} fromIndex
 * @param {string} asOf
 * @param {number} [limit]
 */
export function duePeriods({ start, endDate = null, cycle }, fromIndex, asOf, limit = 12) {
  const out = [];
  for (let i = fromIndex; out.length < limit; i++) {
    const p = billingPeriod(start, cycle, i, endDate);
    if (p.start > asOf) break;
    if (endDate && p.start > endDate) break;
    out.push({ index: i, ...p });
  }
  return out;
}

/**
 * Hợp đồng đã hết hạn khi kỳ kế tiếp bắt đầu sau ngày kết thúc
 * @param {{ start: string, endDate?: string | null, cycle: string }} c
 * @param {number} nextIndex
 */
export const isExhausted = ({ start, endDate = null, cycle }, nextIndex) => !!endDate && billingPeriod(start, cycle, nextIndex, endDate).start > endDate;
