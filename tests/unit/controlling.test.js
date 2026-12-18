import { describe, expect, it } from 'vitest';
import { allocate, budgetCheck, copa, costSheet, monthlySpread, variance } from '../../src/modules/controlling/logic';

describe('budget check', () => {
  const base = { budget: 1000, actual: 500, committed: 200 };
  it('ok, warn, block by what the spend would leave', () => {
    expect(budgetCheck({ ...base, request: 100 })).toMatchObject({ status: 'ok', available: 300, use: 80 });
    expect(budgetCheck({ ...base, request: 200 })).toMatchObject({ status: 'warn', use: 90 });
    expect(budgetCheck({ ...base, request: 301 }).status).toBe('block');
    expect(budgetCheck({ ...base, request: 301, tolerance: 0.05 }).status).toBe('warn');
    expect(budgetCheck({ budget: 0, actual: 0, committed: 0, request: 1 }).status).toBe('block');
  });
  it('variance sign depends on cost or revenue', () => {
    expect(variance(90, 100)).toEqual({ abs: -10, pct: -10, favourable: true });
    expect(variance(90, 100, 'revenue').favourable).toBe(false);
    expect(variance(5, 0).pct).toBeNull();
  });
});

describe('allocation', () => {
  it('shares by driver and always sums to the pool', () => {
    const r = allocate(1000, { a: 1, b: 1, c: 1 });
    expect(Object.values(r).reduce((s, x) => s + x, 0)).toBe(1000);
    expect(allocate(600, { a: 1, b: 2 })).toEqual({ a: 200, b: 400 });
    expect(allocate(100, { a: 0 })).toEqual({});
  });
  it('spreads a budget over 12 months without losing a dong', () => expect(monthlySpread(1000).reduce((s, x) => s + x, 0)).toBe(1000));
});

describe('profitability and cost sheet', () => {
  it('groups, margins and overhead', () => {
    const r = copa([{ product: 'A', revenue: 100, cogs: 60 }, { product: 'A', revenue: 100, cogs: 70 }, { product: 'B', revenue: 50, cogs: 60 }], 'product', 0.1);
    expect(r[0]).toMatchObject({ key: 'A', revenue: 200, gross: 70, grossPct: 35, overhead: 20, net: 50, netPct: 25 });
    expect(r[1].net).toBe(-15);
  });
  it('unit cost: scrap on material, overhead on direct', () => expect(costSheet({ material: 1000, labourHours: 2, machineHours: 1, scrapPct: 10, rates: { labour: 100, machine: 200, overheadPct: 10 } })).toEqual({ material: 1100, labour: 200, machine: 200, overhead: 150, total: 1650 }));
});
