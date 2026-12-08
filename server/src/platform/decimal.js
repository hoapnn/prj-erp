// Số thập phân chính xác cho tiền, số lượng, tỷ giá: BigInt + số chữ số lẻ (Report P0 #9, migration 0007).
// Không bao giờ nhân/chia tiền bằng Number. Làm tròn "half up" (0,5 làm tròn ra xa số 0), như cách làm tròn
// trên hoá đơn và trong HTKK. Hàm thuần, không phụ thuộc CSDL, có unit test (test/decimal.test.ts).

/** @typedef {{ v: bigint, s: number }} Dec  giá trị = v / 10^s */

const POW = (n) => 10n ** BigInt(n);

/**
 * Đọc số từ chuỗi ('1234.50', '-0.5'), số JS hoặc BigInt. Số JS đọc qua chuỗi thập phân ngắn nhất của nó,
 * nên 0.1 là đúng 0,1. Từ chối NaN, vô cực, dạng mũ.
 * @returns {Dec}
 */
export function dec(x) {
  if (typeof x === 'object' && x !== null && typeof x.v === 'bigint') return x;
  if (typeof x === 'bigint') return { v: x, s: 0 };
  if (typeof x === 'number' && !Number.isFinite(x)) throw new RangeError(`Không phải số hữu hạn: ${x}`);
  const str = String(x).trim();
  const m = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(str);
  if (!m) throw new RangeError(`Số không hợp lệ: "${str}"`);
  const frac = m[3] || '';
  const v = BigInt(m[2] + frac) * (m[1] === '-' ? -1n : 1n);
  return { v, s: frac.length };
}

const align = (a, b) => {
  const s = Math.max(a.s, b.s);
  return [a.v * POW(s - a.s), b.v * POW(s - b.s), s];
};

export const add = (a, b) => {
  const [x, y, s] = align(dec(a), dec(b));
  return { v: x + y, s };
};
export const sub = (a, b) => {
  const [x, y, s] = align(dec(a), dec(b));
  return { v: x - y, s };
};
export const mul = (a, b) => {
  const x = dec(a);
  const y = dec(b);
  return { v: x.v * y.v, s: x.s + y.s };
};
export const neg = (a) => {
  const x = dec(a);
  return { v: -x.v, s: x.s };
};
/** So sánh: -1, 0, 1 */
export const cmp = (a, b) => {
  const [x, y] = align(dec(a), dec(b));
  return x < y ? -1 : x > y ? 1 : 0;
};
export const isZero = (a) => dec(a).v === 0n;
export const sign = (a) => {
  const v = dec(a).v;
  return v < 0n ? -1 : v > 0n ? 1 : 0;
};

/** Chia nguyên BigInt làm tròn half-up (ra xa 0) */
function divRound(n, d) {
  if (d < 0n) return divRound(-n, -d);
  const q = n / d;
  const r = n % d;
  if (r === 0n) return q;
  const twice = (r < 0n ? -r : r) * 2n;
  if (twice >= d) return n < 0n ? q - 1n : q + 1n;
  return q;
}

/** Làm tròn tới `scale` chữ số lẻ (half-up) */
export function round(a, scale) {
  const x = dec(a);
  if (x.s <= scale) return { v: x.v * POW(scale - x.s), s: scale };
  return { v: divRound(x.v, POW(x.s - scale)), s: scale };
}

/** a / b làm tròn tới `scale` chữ số lẻ */
export function div(a, b, scale) {
  const x = dec(a);
  const y = dec(b);
  if (y.v === 0n) throw new RangeError('Chia cho 0');
  // a/b = (x.v / 10^x.s) / (y.v / 10^y.s); kết quả * 10^scale
  return { v: divRound(x.v * POW(y.s + scale), y.v * POW(x.s)), s: scale };
}

/** Chuỗi thập phân với đúng `scale` chữ số lẻ (mặc định giữ nguyên) */
export function toStr(a, scale) {
  let x = dec(a);
  if (scale !== undefined) x = round(x, scale);
  const neg = x.v < 0n;
  const digits = (neg ? -x.v : x.v).toString().padStart(x.s + 1, '0');
  const int = x.s ? digits.slice(0, -x.s) : digits;
  const frac = x.s ? `.${digits.slice(-x.s)}` : '';
  return `${neg ? '-' : ''}${int}${frac}`;
}

/**
 * Sang Number cho JSON/API, chỉ khi không mất chính xác (quá 2^53 thì ném lỗi, không âm thầm làm sai số tiền).
 */
export function toNumber(a) {
  const x = dec(a);
  const n = Number(toStr(x));
  if (!Number.isFinite(n) || cmp(dec(n), x) !== 0) throw new RangeError(`Số ${toStr(x)} vượt độ chính xác của Number`);
  return n;
}

/** Số chữ số lẻ của tiền theo tiền tệ: VND đến đồng, còn lại đến cent */
export const precision = (currency) => (currency === 'VND' ? 0 : 2);

/** Làm tròn tiền theo tiền tệ, trả Number (an toàn) */
export const money = (x, currency) => toNumber(round(x, precision(currency)));

/**
 * Tiền một dòng: net = SL × đơn giá × (1 − CK%), VAT = net × thuế suất (%), làm tròn từng bước theo tiền tệ.
 * @param {{ qty: number|string, unitPrice: number|string, discountPct?: number|string, ratePct: number|string }} l
 * @returns {{ net: number, vat: number, total: number }}
 */
export function lineAmounts(l, currency) {
  const p = precision(currency);
  const gross = mul(l.qty, l.unitPrice);
  const net = round(div(mul(gross, sub(100, l.discountPct ?? 0)), 100, p + 6), p);
  const vat = round(div(mul(net, l.ratePct), 100, p + 6), p);
  return { net: toNumber(net), vat: toNumber(vat), total: toNumber(add(net, vat)) };
}

/** Cộng một cột của nhiều dòng, chính xác */
export const sumOf = (rows, key) => rows.reduce((t, r) => add(t, r[key]), dec(0));

/** Quy đổi sang tiền hạch toán: số × tỷ giá, làm tròn theo tiền hạch toán (Q3) */
export const toBase = (amount, fxRate, baseCurrency = 'VND') => toNumber(round(mul(amount, fxRate), precision(baseCurrency)));

/** amount × part / whole làm tròn theo tiền tệ (ví dụ phần chưa VAT của một lần thu) */
export const prorate = (amount, part, whole, currency) => (isZero(whole) ? 0 : toNumber(div(mul(amount, part), whole, precision(currency))));
