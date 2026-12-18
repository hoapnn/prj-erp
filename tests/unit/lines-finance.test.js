// Document lines (net, discount, VAT by rate) and the receivable / payable state of invoices and bills.
import { describe, expect, it } from 'vitest';
import { lineNet, lineTotals, linesValid } from '../../src/ui/lines';
import { agingBucket, billWithBalance, withBalance } from '../../src/modules/finance/logic';
import { TODAY_ISO, addDays } from '../../src/platform/format';

const lines = [
  { name: 'Licence', qty: 2, price: 100_000, discount: 10, vat: '10' },
  { name: 'Book', qty: 1, price: 50_000, discount: 0, vat: '5' },
  { name: 'Training', qty: 1, price: 20_000, discount: 0, vat: 'exempt' },
];

describe('lines', () => {
  it('applies the line discount before VAT', () => {
    expect(lineNet(lines[0])).toBe(180_000);
  });
  it('totals net, VAT and VAT per rate', () => {
    expect(lineTotals(lines)).toEqual({ net: 250_000, vat: 20_500, total: 270_500, byRate: { '10%': 18_000, '5%': 2_500, exempt: 0 } });
  });
  it('treats 8% (reduced rate, decree 174/2025) and 0% as rates', () => {
    const t = lineTotals([{ qty: 1, price: 1_000_000, vat: '8' }, { qty: 1, price: 1_000_000, vat: '0' }]);
    expect(t.vat).toBe(80_000);
    expect(t.byRate).toEqual({ '8%': 80_000, '0%': 0 });
  });
  it('reads empty or bad numbers as zero', () => {
    expect(lineNet({ qty: '', price: 'x' })).toBe(0);
    expect(lineTotals([]).total).toBe(0);
  });
  it('validates lines', () => {
    expect(linesValid(lines)).toBe(true);
    expect(linesValid([])).toBe(false);
    expect(linesValid([{ ...lines[0], qty: 0 }])).toBe(false);
    expect(linesValid([{ ...lines[0], discount: 120 }])).toBe(false);
    expect(linesValid([{ ...lines[0], name: '  ' }])).toBe(false);
  });
});

describe('invoice balance', () => {
  const inv = { id: 'inv1', status: 'issued', currency: 'VND', dueDate: addDays(TODAY_ISO, -10), lines };
  it('is open until paid, partial after a payment, overdue after the due date', () => {
    expect(withBalance({ ...inv, dueDate: addDays(TODAY_ISO, 5) }, []).state).toBe('open');
    expect(withBalance({ ...inv, dueDate: addDays(TODAY_ISO, 5) }, [{ invoice: 'inv1', amount: 100_000 }]).state).toBe('partial');
    const late = withBalance(inv, [{ invoice: 'inv1', amount: 100_000 }, { invoice: 'other', amount: 9e9 }]);
    expect(late).toMatchObject({ total: 270_500, paid: 100_000, balance: 170_500, late: 10, state: 'overdue' });
    expect(late.payments).toHaveLength(1);
  });
  it('is paid when payments cover the total, never with a negative balance', () => {
    const x = withBalance(inv, [{ invoice: 'inv1', amount: 300_000 }]);
    expect(x).toMatchObject({ balance: 0, late: 0, state: 'paid' });
  });
  it('keeps draft and void as they are', () => {
    expect(withBalance({ ...inv, status: 'void' }, []).state).toBe('void');
    expect(withBalance({ ...inv, status: 'draft' }, []).state).toBe('draft');
  });
  it('rounds USD to cents and VND to dong', () => {
    const usd = withBalance({ ...inv, currency: 'USD', lines: [{ qty: 3, price: 0.1, vat: '0' }] }, [{ invoice: 'inv1', amount: 0.1 }, { invoice: 'inv1', amount: 0.2 }]);
    expect(usd.total).toBe(0.3);
    expect(usd.balance).toBe(0);
    const vnd = withBalance({ ...inv, lines: [{ qty: 1, price: 333_333, vat: '8' }] }, []);
    expect(vnd.total).toBe(360_000); // 359 999.64
  });
});

describe('bill balance and aging', () => {
  it('tracks what is still owed to a vendor', () => {
    const b = { id: 'b1', currency: 'VND', total: 1_000_000, dueDate: addDays(TODAY_ISO, -40) };
    expect(billWithBalance(b, [{ bill: 'b1', amount: 400_000 }])).toMatchObject({ paid: 400_000, balance: 600_000, late: 40, state: 'overdue' });
    expect(billWithBalance(b, [{ bill: 'b1', amount: 1_000_000 }]).state).toBe('paid');
  });
  it('puts days late into aging buckets', () => {
    expect([0, -3, 1, 30, 31, 60, 61, 90, 91].map(agingBucket)).toEqual(['current', 'current', 'd30', 'd30', 'd60', 'd60', 'd90', 'd90', 'd90p']);
  });
});
