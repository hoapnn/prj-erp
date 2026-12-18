// SLA của phiếu hỗ trợ
import { describe, expect, it } from 'vitest';
import { SLA_HOURS, hoursLeft, slaDue, slaState } from '../../src/platform/service/sla';

describe('hạn xử lý', () => {
  it('cộng số giờ theo mức ưu tiên', () => {
    expect(slaDue('2026-11-23T01:00:00.000Z', 'urgent')).toBe('2026-11-23T05:00:00.000Z');
    expect(slaDue('2026-11-23T01:00:00.000Z', 'low')).toBe('2026-11-26T01:00:00.000Z');
  });
  it('chính sách riêng của tenant thắng; mức lạ bị chặn', () => {
    expect(slaDue('2026-11-23T00:00:00.000Z', 'normal', { ...SLA_HOURS, normal: 2 })).toBe('2026-11-23T02:00:00.000Z');
    expect(() => slaDue('2026-11-23T00:00:00.000Z', 'asap')).toThrow(RangeError);
  });
});

describe('trạng thái SLA', () => {
  const t = { openedAt: '2026-11-23T00:00:00.000Z', dueAt: '2026-11-23T08:00:00.000Z' };
  it('còn thoải mái, sắp hết, quá hạn', () => {
    expect(slaState(t, '2026-11-23T02:00:00.000Z')).toBe('ok');
    expect(slaState(t, '2026-11-23T06:30:00.000Z')).toBe('at_risk');
    expect(slaState(t, '2026-11-23T08:00:01.000Z')).toBe('breached');
  });
  it('đã xử lý: kịp hay trễ, không còn đếm theo giờ hiện tại', () => {
    expect(slaState({ ...t, resolvedAt: '2026-11-23T07:00:00.000Z' }, '2027-01-01T00:00:00.000Z')).toBe('met');
    expect(slaState({ ...t, resolvedAt: '2026-11-23T09:00:00.000Z' }, '2026-11-23T09:30:00.000Z')).toBe('missed');
  });
  it('giờ còn lại', () => {
    expect(hoursLeft(t.dueAt, '2026-11-23T06:30:00.000Z')).toBe(1.5);
    expect(hoursLeft(t.dueAt, '2026-11-23T10:00:00.000Z')).toBe(-2);
  });
});
