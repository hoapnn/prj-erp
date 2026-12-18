// Today and the quarter come from the demo clock, the only place that names the demo day
export { TODAY_ISO, QUARTER_START, QUARTER_END } from './clock';
import { TODAY_ISO } from './clock';

const NAMES = {
  en: { months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
  vi: { months: null, days: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] },
};
// The interface language for day and month names (set by the i18n provider; Vietnamese writes days as 23/11)
const LANG = { code: 'en' };
export const setFormatLocale = (code) => {
  LANG.code = NAMES[code] ? code : 'en';
};

export const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const toISO = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (iso, n) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const dayDiff = (iso, from = TODAY_ISO) => Math.round((parseISO(iso) - parseISO(from)) / 864e5);

export const fmtShort = (iso) => {
  const d = parseISO(iso);
  return LANG.code === 'vi' ? `${d.getDate()}/${d.getMonth() + 1}` : `${NAMES.en.months[d.getMonth()]} ${d.getDate()}`;
};
export const dayName = (iso) => NAMES[LANG.code].days[parseISO(iso).getDay()];
export const fmtDay = (iso) => `${dayName(iso)}, ${fmtShort(iso)}`;

export const fmtTime = (t, mode = '12h') => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  if (mode === '24h') return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const ap = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 || 12;
  return `${hh}:${String(m).padStart(2, '0')} ${ap}`;
};

// The organization's currency (set by the platform store for the signed-in tenant)
const MONEY = { currency: 'USD' };
export const setMoneyCurrency = (c) => {
  MONEY.currency = c || 'USD';
};
export const moneyCurrency = () => MONEY.currency;

// Deal values and pipeline sums: v is in thousands of USD, or millions of VND
export const fmtK = (v, digits = 0) => {
  const trim = (x) => (digits ? x.replace(/\.0+$/, '') : x);
  if (MONEY.currency === 'VND') {
    if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(2).replace(/\.?0+$/, '')}B ₫`;
    return `${trim(v.toFixed(digits))}M ₫`;
  }
  if (Math.abs(v) >= 1000) return `$${(v / 1000).toFixed(2).replace(/\.?0+$/, '')}M`;
  return `$${trim(v.toFixed(digits))}K`;
};
/** A full amount: 48000 USD → "$48,000.00"-style, 1650000 VND → "1.650.000 ₫" */
export const fmtMoney = (n, currency = MONEY.currency) =>
  currency === 'VND' ? `${Math.round(n).toLocaleString('vi-VN')} ₫` : `${currency === 'USD' ? '$' : `${currency} `}${Number(n).toLocaleString('en-US', { minimumFractionDigits: Math.round(n * 100) % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** A quote total as a deal value (thousands of USD, millions of VND) */
export const toDealValue = (total, currency = MONEY.currency) => Math.round((total / (currency === 'VND' ? 1e6 : 1e3)) * 10) / 10;

export const initials = (name) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const AVATAR_TONES = [
  ['#e8eefc', '#4256b8'],
  ['#fdeee4', '#b8572a'],
  ['#e6f5ee', '#1f7a51'],
  ['#f3e9fb', '#7a43b6'],
  ['#fdf3d9', '#9a6a0c'],
  ['#fde8ec', '#b83a5a'],
  ['#e5f3f7', '#1f6f86'],
];
export const toneFor = (key) => {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
};

export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
