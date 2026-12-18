import { describe, expect, it } from 'vitest';
import { moveDeal, quoteProblems, quoteTotals } from '../../src/platform/crm/quote.js';

describe('crm quote', () => {
  it('totals with discount and vat, rounded per line', () => {
    const t = quoteTotals([
      { qty: 2400, price: 20, discount: 0, vat: 'exempt' },
      { qty: 1, price: 4000, discount: 0, vat: '10' },
    ]);
    expect(t).toEqual({ net: 52000, vat: 400, total: 52400 });
    expect(quoteTotals([{ qty: 3, price: 33.33, discount: 10, vat: '8' }])).toEqual({ net: 89.99, vat: 7.2, total: 97.19 });
    expect(quoteTotals([])).toEqual({ net: 0, vat: 0, total: 0 });
  });
  it('finds bad lines', () => {
    expect(quoteProblems([])).toEqual(['lines']);
    expect(quoteProblems([{ qty: 0, price: 1 }, { qty: 1, price: -1, discount: 120 }])).toEqual(['lines.0.qty', 'lines.1.price', 'lines.1.discount']);
    expect(quoteProblems([{ qty: 1, price: 0, discount: 0, vat: '10' }])).toEqual([]);
    expect(quoteProblems([], { draft: true })).toEqual([]);
    expect(quoteProblems([{ qty: 0, price: 5 }], { draft: true })).toEqual([]);
    expect(quoteProblems([{ qty: -1, price: 5 }], { draft: true })).toEqual(['lines.0.qty']);
  });
  it('a deal won is dated today, moving out restores the planned date', () => {
    const d = { id: 'd1', stage: 'negotiation', close: '2026-12-20' };
    const won = moveDeal(d, 'won', '2026-11-23');
    expect(won).toMatchObject({ stage: 'won', close: '2026-11-23', prevClose: '2026-12-20' });
    expect(moveDeal(won, 'proposal', '2026-11-24')).toEqual({ id: 'd1', stage: 'proposal', close: '2026-12-20' });
    expect(moveDeal(d, 'negotiation', 'x')).toBe(d);
  });
});
