// ---- Demo clock: the one place that says what "today" is ----
// The demo lives on Mon Nov 23, 2026. The clock starts at 14:20 and ticks in real time but never leaves that day:
// seed data (messages, tasks, calendar) is written relative to it, so past midnight the seed messages would read
// "Yesterday" while the top bar still says Mon, Nov 23. Code must not write the date itself: use TODAY_ISO,
// demoNow(), demoAt() or the period helpers below (a unit test fails on a hard-coded demo date outside seed data).
// Moving the demo day = changing DEMO_DATE (seed files that use literal dates around it move with it by hand).
export const DEMO_DATE = '2026-11-23';
const DEMO_HOUR = 14;
const DEMO_MINUTE = 20;
const [DY, DM, DD] = DEMO_DATE.split('-').map(Number);
/** Today of the demo, 'YYYY-MM-DD' */
export const TODAY_ISO = DEMO_DATE;
/** First and last day of the demo's calendar quarter */
export const QUARTER_START = `${DY}-${String(Math.floor((DM - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
export const QUARTER_END = (() => {
  const endMonth = Math.floor((DM - 1) / 3) * 3 + 3;
  return `${DY}-${String(endMonth).padStart(2, '0')}-${String(new Date(DY, endMonth, 0).getDate()).padStart(2, '0')}`;
})();
/** A local time on the demo day ('13:58'), or n days away from it, as epoch ms */
export const demoAt = (hhmm = '00:00', days = 0) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(DY, DM - 1, DD + days, h, m).getTime();
};
const DEMO_START = demoAt(`${DEMO_HOUR}:${DEMO_MINUTE}`);
const DEMO_DAY_END = demoAt('23:59') + 59e3;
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
