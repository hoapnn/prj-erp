// Day and month names follow the interface language; English output stays exactly as before.
import { afterEach, describe, expect, it } from 'vitest';
import { dayName, fmtDay, fmtShort, setFormatLocale } from '../../src/platform/format';

afterEach(() => setFormatLocale('en'));

describe('format locale', () => {
  it('English: Mon, Nov 23', () => {
    expect(fmtDay('2026-11-23')).toBe('Mon, Nov 23');
    expect(fmtShort('2026-01-05')).toBe('Jan 5');
    expect(dayName('2026-11-29')).toBe('Sun');
  });
  it('Vietnamese: T2, 23/11 and CN for Sunday', () => {
    setFormatLocale('vi');
    expect(fmtDay('2026-11-23')).toBe('T2, 23/11');
    expect(fmtShort('2026-01-05')).toBe('5/1');
    expect(dayName('2026-11-29')).toBe('CN');
  });
  it('a language without its own names falls back to English', () => {
    setFormatLocale('zh');
    expect(fmtDay('2026-11-23')).toBe('Mon, Nov 23');
  });
});
