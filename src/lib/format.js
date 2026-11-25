export const TODAY_ISO = '2026-11-23';
export const QUARTER_END = '2026-12-31';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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

export const fmtDay = (iso) => {
  const d = parseISO(iso);
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
};
export const fmtShort = (iso) => {
  const d = parseISO(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};
export const dayName = (iso) => DAYS[parseISO(iso).getDay()];

export const fmtTime = (t, mode = '12h') => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  if (mode === '24h') return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const ap = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 || 12;
  return `${hh}:${String(m).padStart(2, '0')} ${ap}`;
};

// v is in thousands of USD
export const fmtK = (v, digits = 0) => {
  if (Math.abs(v) >= 1000) return `$${(v / 1000).toFixed(2).replace(/\.?0+$/, '')}M`;
  const s = v.toFixed(digits);
  return `$${digits ? s.replace(/\.0+$/, '') : s}K`;
};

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
