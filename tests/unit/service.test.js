import { describe, expect, it } from 'vitest';
import { bill, coverage, escalation, firstTimeFix, km, lowVanParts, rankTechs, renewals, slaMet, warrantyEnd } from '../../src/modules/service/logic';

const unit = { id: 'u', soldOn: '2026-01-31', warrantyMonths: 12 };

describe('cover', () => {
  it('warranty ends one year after the sale', () => expect(warrantyEnd(unit)).toBe('2027-01-31'));
  it('warranty first, then AMC, then chargeable', () => {
    const amc = [{ id: 'c', unit: 'u', from: '2027-02-01', to: '2028-01-31' }];
    expect(coverage(unit, amc, '2026-12-01').kind).toBe('warranty');
    expect(coverage(unit, amc, '2027-06-01')).toMatchObject({ kind: 'amc', contract: 'c' });
    expect(coverage(unit, amc, '2028-02-01').kind).toBe('chargeable');
    expect(coverage(undefined, [], '2026-12-01').kind).toBe('chargeable');
  });
});

describe('dispatch', () => {
  const techs = [
    { id: 'a', skills: ['gateway'], status: 'available', geo: { lat: 10.8, lng: 106.7 } },
    { id: 'b', skills: ['gateway'], status: 'available', geo: { lat: 10.95, lng: 106.8 } },
    { id: 'c', skills: ['tracker'], status: 'available', geo: { lat: 10.8, lng: 106.7 } },
    { id: 'd', skills: ['gateway'], status: 'off', geo: { lat: 10.8, lng: 106.7 } },
  ];
  const ticket = { skill: 'gateway', geo: { lat: 10.81, lng: 106.71 } };
  it('distance in km', () => expect(km({ lat: 10.8, lng: 106.7 }, { lat: 10.8, lng: 106.7 })).toBe(0));
  it('needs the skill and being on duty; nearest first', () => {
    const r = rankTechs({ ticket, techs, open: [], vans: {} });
    expect(r.map((x) => x.tech.id)).toEqual(['a', 'b']);
  });
  it('a heavy load or a van with the part changes the order', () => {
    const open = [{ tech: 'a' }, { tech: 'a' }, { tech: 'a' }, { tech: 'a' }];
    expect(rankTechs({ ticket, techs, open, vans: {} })[0].tech.id).toBe('b');
    const far = rankTechs({ ticket: { ...ticket, part: 'P' }, techs, open: [], vans: { b: { P: 2 } } });
    expect(far.find((x) => x.tech.id === 'b').hasPart).toBe(true);
  });
});

describe('billing', () => {
  const base = { hours: 2, rate: 350000, travelKm: 10, kmRate: 8000, parts: [{ qty: 1, price: 450000 }] };
  it('chargeable pays everything plus VAT', () => expect(bill({ cover: 'chargeable', ...base })).toMatchObject({ net: 1230000, vat: 123000, total: 1353000, waived: 0 }));
  it('AMC pays parts only', () => expect(bill({ cover: 'amc', ...base })).toMatchObject({ net: 450000, total: 495000, waived: 780000 }));
  it('warranty is free', () => expect(bill({ cover: 'warranty', ...base })).toMatchObject({ net: 0, total: 0, waived: 1230000 }));
});

describe('SLA and KPIs', () => {
  const t = { openedAt: '2026-11-20T08:00', dueAt: '2026-11-20T16:00', status: 'open' };
  it('escalates by SLA state', () => {
    expect(escalation(t, '2026-11-20T09:00')).toBe(0);
    expect(escalation(t, '2026-11-20T15:00')).toBe(1);
    expect(escalation(t, '2026-11-20T17:00')).toBe(2);
    expect(escalation({ ...t, status: 'closed' }, '2026-11-21T17:00')).toBe(0);
  });
  it('first-time fix and SLA met', () => {
    const list = [{ status: 'closed', visits: 1, resolvedAt: 'a', dueAt: 'b' }, { status: 'closed', visits: 2, resolvedAt: 'c', dueAt: 'b' }, { status: 'open' }];
    expect(firstTimeFix(list)).toBe(50);
    expect(slaMet(list)).toBe(50);
    expect(firstTimeFix([])).toBeNull();
  });
  it('renewals and van minimum', () => {
    expect(renewals([{ to: '2026-12-10' }, { to: '2027-06-01' }], '2026-11-23', 60)).toHaveLength(1);
    expect(lowVanParts({ A: 1 }, { A: 2, B: 1 })).toEqual([{ sku: 'A', have: 1, min: 2 }, { sku: 'B', have: 0, min: 1 }]);
  });
});
