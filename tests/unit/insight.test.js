import { describe, expect, it } from 'vitest';
import { anomalies, backtest, ccc, churnRisk, creditRisk, dataQuality, drill, forecast, growth, margin, trend, turnover } from '../../src/modules/insight/logic';

describe('finance KPIs', () => {
  it('CCC = DIO + DSO - DPO', () => expect(ccc({ revenue: 3650, cogs: 3650, inventory: 300, receivables: 400, payables: 200 })).toEqual({ dio: 30, dso: 40, dpo: 20, ccc: 50 }));
  it('turnover, margin, growth', () => { expect(turnover(800, 100)).toBe(8); expect(turnover(1, 0)).toBeNull(); expect(margin(100, 60)).toBe(40); expect(growth([100, 110])).toBe(10); expect(growth([5])).toBeNull(); });
});

describe('forecast', () => {
  const line = Array.from({ length: 10 }, (_, i) => 100 + i * 10);
  it('extends a straight line', () => { expect(trend(line).slope).toBeCloseTo(10); expect(forecast(line, 2, 12)).toEqual([200, 210]); });
  it('follows a repeating season once two periods exist', () => {
    const season = [1, 2, 3, 4];
    const s = Array.from({ length: 12 }, (_, i) => 100 * season[i % 4]);
    expect(forecast(s, 4, 4)).toEqual([100, 200, 300, 400]);
    expect(backtest(s, 4, 4)).toBeLessThan(5);
  });
  it('finds a month that is far from the rest', () => {
    const a = anomalies([100, 102, 98, 101, 99, 40, 100, 103]);
    expect(a.map((x) => x.i)).toEqual([5]);
    expect(anomalies([100, 101, 99, 100])).toEqual([]);
  });
});

describe('risk', () => {
  it('churn grows with silence and falling orders', () => {
    const ok = churnRisk({ daysSinceOrder: 10, usualGap: 30, orders: [5, 5, 5, 6, 6, 6], avgOverdueDays: 0 });
    const bad = churnRisk({ daysSinceOrder: 75, usualGap: 30, orders: [6, 5, 4, 2, 1, 0], avgOverdueDays: 30 });
    expect(ok.level).toBe('low');
    expect(bad.level).toBe('high');
    expect(bad.score).toBeGreaterThan(ok.score);
  });
  it('credit grade and suggested limit', () => {
    expect(creditRisk({ limit: 100000000, balance: 20000000, avgOverdueDays: 0 })).toMatchObject({ grade: 'A', suggested: 120000000 });
    expect(creditRisk({ limit: 100000000, balance: 120000000, avgOverdueDays: 30, disputes: 2 })).toMatchObject({ grade: 'D', suggested: 30000000 });
  });
});

describe('drill and data quality', () => {
  const rows = [{ region: 'S', channel: 'D', product: 'G', amount: 60 }, { region: 'S', channel: 'O', product: 'G', amount: 20 }, { region: 'N', channel: 'D', product: 'T', amount: 20 }];
  it('drills one level at a time', () => {
    expect(drill(rows, ['region', 'channel', 'product'], [])).toEqual([{ key: 'S', value: 80, share: 80 }, { key: 'N', value: 20, share: 20 }]);
    expect(drill(rows, ['region', 'channel', 'product'], ['S']).map((x) => x.key)).toEqual(['D', 'O']);
    expect(drill(rows, ['region', 'channel', 'product'], ['S', 'D', 'G'])).toEqual([]);
  });
  it('rejects missing, non-positive and duplicate rows', () => {
    const r = dataQuality([{ key: 'a', region: 'S', channel: 'D', product: 'G', amount: 5 }, { key: 'b', region: '', channel: 'D', product: 'G', amount: 5 }, { key: 'c', region: 'S', channel: 'D', product: 'G', amount: 0 }, { key: 'x', region: 'S', channel: 'D', product: 'G', amount: 5 }], new Set(['x']));
    expect(r.good.map((x) => x.key)).toEqual(['a']);
    expect(r.rejected.map((x) => x.reason)).toEqual(['missing', 'amount', 'duplicate']);
  });
});
