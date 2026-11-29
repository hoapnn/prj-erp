// Đọc số tiền bằng chữ tiếng Việt (dòng "Số tiền viết bằng chữ" trên hoá đơn)
const D = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

// Một nhóm ba chữ số; full = đọc cả "không trăm", "linh" khi nhóm đứng sau một nhóm khác
function group(n, full) {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  const out = [];
  if (full || h) out.push(`${D[h]} trăm`);
  if (t === 0) {
    if (u && (full || h)) out.push('linh');
  } else if (t === 1) out.push('mười');
  else out.push(`${D[t]} mươi`);
  if (u === 1) out.push(t > 1 ? 'mốt' : 'một');
  else if (u === 4) out.push(t > 1 ? 'tư' : 'bốn');
  else if (u === 5) out.push(t >= 1 ? 'lăm' : 'năm');
  else if (u) out.push(D[u]);
  return out.join(' ');
}

const UNITS = ['', 'nghìn', 'triệu'];

// Dưới một tỷ
function belowBillion(n, full) {
  const parts = [];
  const groups = [Math.floor(n / 1e6), Math.floor((n % 1e6) / 1e3), n % 1e3];
  let started = full;
  groups.forEach((g, i) => {
    if (!g) return;
    parts.push(`${group(g, started)}${UNITS[2 - i] ? ` ${UNITS[2 - i]}` : ''}`);
    started = true;
  });
  return parts.join(' ');
}

/** Số nguyên không âm thành chữ: 1250000 → "một triệu hai trăm năm mươi nghìn" */
export function numberToWords(n, full = false) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('numberToWords: số nguyên không âm');
  if (n === 0) return full ? '' : 'không';
  if (n < 1e9) return belowBillion(n, full);
  const high = Math.floor(n / 1e9);
  const low = n % 1e9;
  return [`${numberToWords(high, full)} tỷ`, low ? belowBillion(low, true) : ''].filter(Boolean).join(' ');
}

const CURRENCY = { VND: ['đồng', null], USD: ['đô la Mỹ', 'xu'], EUR: ['euro', 'xu'] };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Số tiền bằng chữ, viết hoa chữ đầu: 1250000 VND → "Một triệu hai trăm năm mươi nghìn đồng" */
export function amountInWords(amount, currency = 'VND') {
  const [major, minor] = CURRENCY[currency] || [currency, 'xu'];
  const neg = amount < 0;
  // làm tròn theo đơn vị nhỏ nhất trước rồi mới tách phần nguyên: 1.999 USD là "hai đô la", không phải "một đô la một trăm xu"
  const units = Math.round(Math.abs(amount) * (minor ? 100 : 1));
  const whole = minor ? Math.floor(units / 100) : units;
  const cents = minor ? units % 100 : 0;
  let s = `${numberToWords(whole)} ${major}`;
  if (cents) s += ` ${numberToWords(cents)} ${minor}`;
  return cap(`${neg ? 'âm ' : ''}${s}`);
}
