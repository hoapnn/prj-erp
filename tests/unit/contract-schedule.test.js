// Lịch lập hoá đơn định kỳ của hợp đồng bán
import { describe, expect, it } from 'vitest';
import { addDays, addMonths, billingPeriod, duePeriods, isExhausted } from '../../src/platform/contracts/schedule';

describe('cộng tháng, ngày', () => {
  it('kẹp về ngày cuối tháng ngắn và qua năm', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('kỳ lập hoá đơn', () => {
  it('tháng: 01/12 → 31/12; tính từ ngày bắt đầu nên 31/01 không trôi sau tháng 2', () => {
    expect(billingPeriod('2026-12-01', 'month', 0)).toEqual({ start: '2026-12-01', end: '2026-12-31', next: '2027-01-01' });
    expect(billingPeriod('2026-01-31', 'month', 1)).toEqual({ start: '2026-02-28', end: '2026-03-30', next: '2026-03-31' });
    expect(billingPeriod('2026-01-31', 'month', 2).start).toBe('2026-03-31');
  });
  it('quý và năm', () => {
    expect(billingPeriod('2026-01-01', 'quarter', 1)).toMatchObject({ start: '2026-04-01', end: '2026-06-30' });
    expect(billingPeriod('2026-03-15', 'year', 0)).toMatchObject({ end: '2027-03-14' });
  });
  it('kỳ cuối kẹp theo ngày kết thúc hợp đồng', () => {
    expect(billingPeriod('2026-01-01', 'quarter', 0, '2026-02-10').end).toBe('2026-02-10');
  });
  it('chu kỳ lạ bị chặn', () => {
    expect(() => billingPeriod('2026-01-01', 'week', 0)).toThrow(RangeError);
  });
});

describe('kỳ đến hạn', () => {
  const c = { start: '2026-10-01', endDate: '2026-12-31', cycle: 'month' };
  it('chỉ kỳ đã bắt đầu, không vượt ngày kết thúc, tiếp từ kỳ chưa lập', () => {
    expect(duePeriods(c, 0, '2026-11-23').map((p) => p.start)).toEqual(['2026-10-01', '2026-11-01']);
    expect(duePeriods(c, 2, '2026-11-23')).toEqual([]);
    expect(duePeriods(c, 0, '2027-06-01').map((p) => p.start)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
  });
  it('không có ngày kết thúc: giới hạn số kỳ một lần', () => {
    expect(duePeriods({ start: '2024-01-01', cycle: 'month' }, 0, '2026-12-01', 5)).toHaveLength(5);
  });
  it('hết kỳ để lập thì hợp đồng cạn', () => {
    expect(isExhausted(c, 3)).toBe(true);
    expect(isExhausted(c, 2)).toBe(false);
    expect(isExhausted({ start: '2026-01-01', cycle: 'month' }, 99)).toBe(false);
  });
});
