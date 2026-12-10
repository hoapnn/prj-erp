import { describe, expect, it } from 'vitest';
import { lockMinutesLeft, passwordProblems, sessionAlive } from '../../src/platform/auth/policy.js';

describe('password policy', () => {
  it('accepts a long mixed password', () => expect(passwordProblems('Cam-on-ban-2026')).toEqual([]));
  it('flags short, missing letters or digits', () => {
    expect(passwordProblems('abc1')).toEqual(['short']);
    expect(passwordProblems('1234567890123')).toContain('no_letter');
    expect(passwordProblems('abcdefghijkl')).toContain('no_digit');
  });
  it('flags common and login-based passwords', () => {
    expect(passwordProblems('Password2026!')).toContain('common');
    expect(passwordProblems('thinh.nguyen99x', { login: 'thinh.nguyen@vvs.vn' })).toContain('has_login');
  });
});
describe('lock and session', () => {
  const now = Date.parse('2026-12-10T08:00:00Z');
  it('counts lock minutes', () => {
    expect(lockMinutesLeft('2026-12-10T08:15:00Z', now)).toBe(15);
    expect(lockMinutesLeft('2026-12-10T07:59:00Z', now)).toBe(0);
    expect(lockMinutesLeft(null, now)).toBe(0);
  });
  it('expires by absolute, idle and revoke', () => {
    const s = { expiresAt: '2026-12-10T20:00:00Z', lastSeenAt: '2026-12-10T07:00:00Z', idleMinutes: 120 };
    expect(sessionAlive(s, now)).toBe(true);
    expect(sessionAlive({ ...s, lastSeenAt: '2026-12-10T05:00:00Z' }, now)).toBe(false);
    expect(sessionAlive({ ...s, expiresAt: '2026-12-10T07:30:00Z' }, now)).toBe(false);
    expect(sessionAlive({ ...s, revokedAt: '2026-12-10T07:10:00Z' }, now)).toBe(false);
  });
});
