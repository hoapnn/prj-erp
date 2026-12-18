// Colour scheme: the saved choice, resolving "system", and the accent scale flipping in dark mode.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map();
const attrs = {};
const vars = {};
let osDark = false;
beforeEach(() => {
  store.clear();
  for (const k of Object.keys(attrs)) delete attrs[k];
  for (const k of Object.keys(vars)) delete vars[k];
  osDark = false;
  vi.stubGlobal('localStorage', { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) });
  vi.stubGlobal('matchMedia', () => ({ matches: osDark, addEventListener: () => {} }));
  vi.stubGlobal('Event', class { constructor(t) { this.type = t; } });
  vi.stubGlobal('window', { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal('document', { documentElement: { setAttribute: (k, v) => (attrs[k] = v), getAttribute: (k) => attrs[k] ?? null, style: { setProperty: (k, v) => (vars[k] = v), colorScheme: '' } } });
});

describe('colour scheme', () => {
  it('defaults to light and keeps an explicit choice', async () => {
    const m = await import('../../src/platform/scheme.js');
    expect(m.getMode()).toBe('light');
    m.setMode('dark');
    expect(m.getMode()).toBe('dark');
    expect(attrs['data-theme']).toBe('dark');
    m.setMode('light');
    expect(attrs['data-theme']).toBe('light');
  });
  it('ignores unknown values', async () => {
    const m = await import('../../src/platform/scheme.js');
    store.set('vvs-scheme', 'sepia');
    expect(m.getMode()).toBe('light');
    m.setMode('sepia');
    expect(store.get('vvs-scheme')).toBe('sepia'); // untouched: setMode refused it
  });
  it('"system" follows the operating system', async () => {
    const m = await import('../../src/platform/scheme.js');
    expect(m.resolveScheme('system')).toBe('light');
    osDark = true;
    expect(m.resolveScheme('system')).toBe('dark');
    m.setMode('system');
    expect(attrs['data-theme']).toBe('dark');
  });
  it('dark mode flips the pale and deep ends of the accent scale, light mode leaves it', async () => {
    const { applyTheme, THEMES } = await import('../../src/platform/themes.js');
    const s = THEMES.emerald.shades;
    attrs['data-theme'] = 'light';
    applyTheme('emerald');
    expect(vars['--b-50']).toBe(s[50]);
    expect(vars['--b-700']).toBe(s[700]);
    attrs['data-theme'] = 'dark';
    applyTheme('emerald');
    expect(vars['--b-50']).toBe(s[900]); // pale tint becomes a deep tint
    expect(vars['--b-700']).toBe(s[200]); // dark text shade becomes light
    expect(vars['--b-500']).toBe(s[500]); // buttons keep their colour
  });
});
