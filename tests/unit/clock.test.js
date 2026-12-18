// The demo day is named in one place (platform/clock.js). Code outside seed data must use the helpers.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_DATE, QUARTER_END, QUARTER_START, TODAY_ISO, demoAt } from '../../src/platform/clock';
import { TODAY_ISO as FORMAT_TODAY, dayDiff } from '../../src/platform/format';

describe('demo clock', () => {
  it('is the single source of today and the quarter', () => {
    expect(TODAY_ISO).toBe(DEMO_DATE);
    expect(FORMAT_TODAY).toBe(DEMO_DATE);
    expect(QUARTER_START).toBe('2026-10-01');
    expect(QUARTER_END).toBe('2026-12-31');
    expect(dayDiff('2026-11-30')).toBe(7);
  });
  it('gives local times on and around the demo day', () => {
    const d = new Date(demoAt('13:58'));
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 23, 13, 58]);
    expect(new Date(demoAt('09:00', -1)).getDate()).toBe(22);
  });
});

describe('no hard-coded demo date outside the clock and seed data', () => {
  const SRC = join(__dirname, '../../src');
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  // seed data is written around the demo day on purpose; messages are copy
  const allowed = (rel) => rel === 'platform/clock.js' || /(^|\/)(data|seed)[^/]*\//.test(rel) || /\/data\.js$|seed\.js$|tenantSeed\.js$|channels\.js$|leads\.js$|messages[^/]*\.js$|\/locales\//.test(rel);
  it('finds none', () => {
    const bad = [];
    for (const f of walk(SRC).filter((x) => /\.(jsx?|tsx?)$/.test(x))) {
      const rel = relative(SRC, f).split('\\').join('/');
      if (allowed(rel)) continue;
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/['"`]2026-11-23|2026,\s*10,\s*23|['"]2026-12-31['"]/.test(line) && !/^\s*(\/\/|\*|\/\*\*)/.test(line)) bad.push(`${rel}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});
