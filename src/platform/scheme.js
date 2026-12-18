// Light / dark colour scheme. The choice ('light' | 'dark' | 'system') is kept per browser; the resolved value is written
// to <html data-theme> so CSS can switch. Default is light (unchanged look); 'system' follows the operating system.
import { useSyncExternalStore } from 'react';

const KEY = 'vvs-scheme';
const EVENT = 'vvs-scheme';
export const MODES = ['light', 'dark', 'system'];

export function getMode() {
  try { const v = localStorage.getItem(KEY); return MODES.includes(v) ? v : 'light'; } catch { return 'light'; }
}
export const resolveScheme = (mode = getMode()) =>
  mode === 'system' ? (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode;

export function applyScheme(mode = getMode()) {
  const s = resolveScheme(mode);
  const root = document.documentElement;
  root.setAttribute('data-theme', s);
  root.style.colorScheme = s;
  window.dispatchEvent(new Event(EVENT));
  return s;
}
export function setMode(mode) {
  if (!MODES.includes(mode)) return;
  try { localStorage.setItem(KEY, mode); } catch { /* private mode: still applies for this page */ }
  applyScheme(mode);
}
/** Call once at start: apply the saved choice and follow the OS while the choice is 'system' */
export function initScheme() {
  applyScheme();
  if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => getMode() === 'system' && applyScheme());
}

const subscribe = (cb) => { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb); };
/** { mode, scheme, setMode, toggle } for React components */
export function useColorScheme() {
  const scheme = useSyncExternalStore(subscribe, () => document.documentElement.getAttribute('data-theme') || 'light', () => 'light');
  const mode = useSyncExternalStore(subscribe, getMode, () => 'light');
  return { mode, scheme, setMode, toggle: () => setMode(scheme === 'dark' ? 'light' : 'dark') };
}
