// Khấu hao TSCĐ và phân bổ công cụ dụng cụ (đường thẳng theo tháng). Hàm thuần dùng chung server và giao diện.
// Cùng quy tắc với src/modules/assets/logic.js (có test so khớp). `prec` là số lẻ của tiền hạch toán (VND 0, USD 2).

const roundTo = (x, prec) => {
  const a = Math.abs(x);
  const shifted = Number(`${Number(a.toPrecision(15))}e${prec}`);
  return (x < 0 ? -1 : 1) * Number(`${Math.round(shifted)}e-${prec}`);
};
export const periodOf = (iso) => String(iso || '').slice(0, 7);
/** '2026-11' + 3 → '2027-02' */
export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export const monthsBetween = (a, b) => {
  const [y1, m1] = a.split('-').map(Number);
  const [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
};

/**
 * Kế hoạch khấu hao: a = { cost, residual, start: 'YYYY-MM', months, stopBefore?: 'YYYY-MM' }.
 * Mỗi tháng bằng nhau, tháng cuối nhận phần làm tròn; dừng trước tháng thanh lý.
 * @returns {{ period: string, amount: number, accumulated: number, nbv: number }[]}
 */
export function schedule(a, prec) {
  const months = Math.max(1, Math.round(Number(a.months) || 1));
  const cost = Number(a.cost) || 0;
  const base = Math.max(0, cost - (Number(a.residual) || 0));
  const each = roundTo(base / months, prec);
  const out = [];
  let acc = 0;
  for (let i = 0; i < months; i++) {
    const period = addMonths(a.start, i);
    if (a.stopBefore && period >= a.stopBefore) break;
    const amount = i === months - 1 ? roundTo(base - acc, prec) : each;
    acc = roundTo(acc + amount, prec);
    out.push({ period, amount, accumulated: acc, nbv: roundTo(cost - acc, prec) });
  }
  return out;
}
export const amountIn = (a, period, prec) => schedule(a, prec).find((x) => x.period === period)?.amount || 0;
export const planEnd = (a) => addMonths(a.start, Math.max(1, Math.round(Number(a.months) || 1)) - 1);

/** Thanh lý: giá trị còn lại rời sổ; thu − chi phí − giá trị còn lại là lãi (hoặc lỗ). accumulated = số đã hạch toán */
export function disposalResult({ cost, accumulated, proceeds = 0, costs = 0 }, prec) {
  const nbv = roundTo((Number(cost) || 0) - (Number(accumulated) || 0), prec);
  return { accumulated: Number(accumulated) || 0, nbv, proceeds: Number(proceeds) || 0, costs: Number(costs) || 0, gain: roundTo((Number(proceeds) || 0) - (Number(costs) || 0) - nbv, prec) };
}
