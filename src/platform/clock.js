// ---- Demo clock: starts Mon Nov 23, 2026 14:20 and ticks in real time ----
// It never leaves the demo day: the rest of the app (TODAY_ISO, tasks, calendar) is pinned to Nov 23, so past
// midnight the seed messages would read "Yesterday" while the top bar still says Mon, Nov 23.
const DEMO_START = new Date(2026, 10, 23, 14, 20).getTime();
const DEMO_DAY_END = new Date(2026, 10, 23, 23, 59, 59).getTime();
const CLOCK_KEY = 'vvs-clock';
let boot = Date.now();
let base = DEMO_START;
try {
  const saved = Number(localStorage.getItem(CLOCK_KEY));
  if (saved > DEMO_START && saved <= DEMO_DAY_END) base = saved; // keep time moving forward across reloads
} catch {
  /* storage unavailable */
}
export const demoNow = () => Math.min(DEMO_DAY_END, base + (Date.now() - boot));
const saveClock = () => {
  try {
    localStorage.setItem(CLOCK_KEY, String(demoNow()));
  } catch {
    /* ignore */
  }
};
/** Back to 14:20, used by "Reset demo data" so the fresh seed conversations line up with the clock again. */
export const resetDemoClock = () => {
  boot = Date.now();
  base = DEMO_START;
  try {
    localStorage.removeItem(CLOCK_KEY);
  } catch {
    /* ignore */
  }
};
if (typeof window !== 'undefined') {
  // beforeunload doesn't fire everywhere (mobile Safari, frames being torn down): save on pagehide/hidden too
  window.addEventListener('beforeunload', saveClock);
  window.addEventListener('pagehide', saveClock);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveClock());
}

export const H = 3600e3;
export const fmtDur = (ms) => {
  const m = Math.max(0, Math.round(ms / 60e3));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const fmtClock = (ms, mode = '12h') => {
  const d = new Date(ms);
  const h = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, '0');
  return mode === '24h' ? `${String(h).padStart(2, '0')}:${mm}` : `${h % 12 || 12}:${mm} ${h >= 12 ? 'PM' : 'AM'}`;
};
export const fmtDayTime = (ms, mode) => {
  const d = new Date(ms);
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()} · ${fmtClock(ms, mode)}`;
};
const startOfDay = (ms) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
/** "Today", "Yesterday" or "Sat, Nov 21" */
export const dayLabel = (ms, now = demoNow()) => {
  const diff = Math.round((startOfDay(now) - startOfDay(ms)) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const d = new Date(ms);
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
};
/** Short time for lists: "2:05 PM", "Yesterday", "Nov 20" */
export const listTime = (ms, mode, now = demoNow()) => {
  const diff = Math.round((startOfDay(now) - startOfDay(ms)) / 864e5);
  if (diff === 0) return fmtClock(ms, mode);
  if (diff === 1) return 'Yesterday';
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

/** Vietnamese → no diacritics (search, SMS segments, slugs) */
export const stripAccents = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
