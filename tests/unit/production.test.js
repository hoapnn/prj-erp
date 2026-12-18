import { describe, expect, it } from 'vitest';
import { activeBom, demandsFromOrders, capacityLoad, explodeBom, lotSize, lowLevelCodes, oee, orderVariance, runMrp, shortages, standardCost } from '../../src/modules/production/logic';

const items = [
  { id: 'g', sku: 'G1', kind: 'fg', onHand: 10, onOrder: 0, safety: 5, lead: 3, stdCost: 0 },
  { id: 'pcb', sku: 'PCB', kind: 'sfg', onHand: 20, onOrder: 0, safety: 0, lead: 2, lot: 50, stdCost: 0 },
  { id: 'ic', sku: 'IC', kind: 'rm', onHand: 100, onOrder: 50, safety: 20, lead: 10, stdCost: 100 },
  { id: 'box', sku: 'BOX', kind: 'rm', onHand: 0, onOrder: 0, safety: 0, lead: 5, stdCost: 50, minQty: 100 },
];
const boms = [
  { id: 'b1', item: 'g', version: 1, status: 'obsolete', lines: [{ item: 'box', qty: 9 }] },
  { id: 'b2', item: 'g', version: 2, status: 'active', lines: [{ item: 'pcb', qty: 1 }, { item: 'box', qty: 1, scrap: 10 }] },
  { id: 'b3', item: 'pcb', version: 1, status: 'active', lines: [{ item: 'ic', qty: 4, scrap: 5 }] },
];
const workCenters = [{ id: 'smt', minPerDay: 480, rate: 10 }, { id: 'asm', minPerDay: 480, rate: 5 }];
const routings = [{ item: 'g', ops: [{ seq: 10, wc: 'asm', setup: 30, run: 6 }] }, { item: 'pcb', ops: [{ seq: 10, wc: 'smt', setup: 60, run: 2 }] }];

describe('BOM', () => {
  it('uses the highest active version', () => expect(activeBom(boms, 'g').id).toBe('b2'));
  it('explodes multi-level with scrap', () => {
    const r = explodeBom(boms, 'g', 100);
    expect(r.find((x) => x.item === 'box').qty).toBe(110);
    expect(r.find((x) => x.item === 'ic').qty).toBe(420); // 100 pcb × 4 × 1.05
    expect(explodeBom(boms, 'g', 100, { deep: false }).map((x) => x.item)).toEqual(['pcb', 'box']);
  });
  it('rejects a loop', () => {
    const loop = [...boms, { id: 'b4', item: 'ic', version: 1, status: 'active', lines: [{ item: 'g', qty: 1 }] }];
    expect(() => explodeBom(loop, 'g', 1)).toThrow(/loop/);
    expect(() => lowLevelCodes(items, loop)).toThrow(/loop/);
  });
  it('low-level codes put components below parents', () => {
    const c = lowLevelCodes(items, boms);
    expect(c.g).toBe(0);
    expect(c.pcb).toBe(1);
    expect(c.ic).toBe(2);
    expect(c.box).toBe(1);
  });
});

describe('MRP', () => {
  it('lot size rounds up to a multiple and a minimum', () => {
    expect(lotSize(0, items[1])).toBe(0);
    expect(lotSize(60, items[1])).toBe(100);
    expect(lotSize(30, items[3])).toBe(100);
    expect(lotSize(7, items[0])).toBe(7);
  });
  it('nets demand against stock, orders and safety stock, then explodes to components', () => {
    const { lines, planned } = runMrp({ items, boms, demands: [{ item: 'g', qty: 100, due: '2026-12-10', source: 'SO' }], today: '2026-11-23' });
    const g = lines.find((l) => l.item === 'g');
    expect(g.net).toBe(95); // 100 − (10 + 0 − 5)
    expect(g.start).toBe('2026-12-07');
    const pcb = lines.find((l) => l.item === 'pcb');
    expect(pcb.gross).toBe(95);
    expect(pcb.net).toBe(75); // 95 − 20
    expect(pcb.planned).toBe(100); // lot of 50
    expect(planned.find((p) => p.item === 'pcb').type).toBe('MO');
    const box = planned.find((p) => p.item === 'box');
    expect(box.type).toBe('PR');
    expect(box.qty).toBe(105); // 95 × 1.1 = 104.5 → whole pieces
    const ic = lines.find((l) => l.item === 'ic');
    expect(ic.gross).toBeCloseTo(100 * 4 * 1.05, 5);
    expect(ic.net).toBeCloseTo(420 - (100 + 50 - 20), 5);
  });
  it('flags orders that should already have started', () => {
    const { planned } = runMrp({ items, boms, demands: [{ item: 'g', qty: 100, due: '2026-11-25' }], today: '2026-11-23' });
    expect(planned.find((p) => p.item === 'g').late).toBe(true);
  });
  it('plans nothing when stock covers demand', () => {
    const { planned } = runMrp({ items, boms, demands: [{ item: 'g', qty: 3, due: '2026-12-10' }], today: '2026-11-23' });
    expect(planned).toEqual([]);
  });
});

describe('capacity and OEE', () => {
  it('compares routing minutes with work-centre capacity', () => {
    const r = capacityLoad({ routings, workCenters, orders: [{ item: 'pcb', qty: 1000 }, { item: 'g', qty: 10 }], days: 5 });
    expect(r.find((x) => x.wc === 'smt')).toMatchObject({ load: 2060, capacity: 2400, over: false });
    const big = capacityLoad({ routings, workCenters, orders: [{ item: 'pcb', qty: 2000 }], days: 5 });
    expect(big[0].over).toBe(true);
  });
  it('OEE multiplies availability, performance and quality', () => {
    const r = oee({ plannedMin: 480, downMin: 48, idealCycleMin: 0.5, produced: 800, good: 784 });
    expect(r.availability).toBe(0.9);
    expect(r.performance).toBeCloseTo(0.9259, 3);
    expect(r.quality).toBe(0.98);
    expect(r.oee).toBeCloseTo(0.9 * 0.9259 * 0.98, 2);
    expect(oee({ plannedMin: 0, produced: 0, good: 0 }).oee).toBe(0);
  });
});

describe('costing', () => {
  const ctx = { items, boms, routings, workCenters };
  it('rolls standard cost up through sub-assemblies', () => {
    const pcb = standardCost(ctx, 'pcb');
    expect(pcb.material).toBe(420); // 4 × 1.05 × 100
    expect(pcb.labour).toBe(20); // 2 min × 10
    const g = standardCost(ctx, 'g');
    expect(g.material).toBe(round0(440 + 55)); // pcb 440 + box 50 × 1.1
    expect(g.labour).toBe(30);
  });
  it('splits the variance into price, usage and efficiency', () => {
    const order = { item: 'pcb', qty: 100, good: 100, issued: [{ item: 'ic', qty: 430, cost: 110 }], ops: [{ seq: 10, wc: 'smt', actualMin: 280 }] };
    const v = orderVariance({ ...ctx, order });
    expect(v.price).toBe(4300); // (110 − 100) × 430
    expect(v.usage).toBe(1000); // (430 − 420) × 100
    expect(v.efficiency).toBe((280 - 200) * 10);
    expect(v.actualMaterial).toBe(47300);
    expect(v.actualLabour).toBe(2800);
    expect(v.unit).toBe(501);
  });
  it('lists the shortages against stock on hand', () => {
    const s = shortages(boms, items, 'g', 100);
    expect(s.find((x) => x.item === 'box')).toMatchObject({ need: 110, short: 110 });
    expect(s.find((x) => x.item === 'pcb')).toMatchObject({ short: 80 });
  });
});
const round0 = (n) => Math.round(n);

describe('demand from sales orders', () => {
  const items = [{ id: 'g', sku: 'GW-G1', name: 'VVS Gateway G1', kind: 'fg' }, { id: 'r', sku: 'RM-X', name: 'Chip', kind: 'rm' }];
  const orders = [
    { id: 'o1', number: 'DH-1', company: 'A', status: 'confirmed', deliveryDate: '2026-12-10', lines: [{ name: 'VVS Gateway G1', qty: 20 }, { name: 'Chip', qty: 5 }, { name: 'Training', qty: 1 }, { name: 'gw-g1 spare', qty: 5 }] },
    { id: 'o2', number: 'DH-2', company: 'B', status: 'delivered', lines: [{ name: 'VVS Gateway G1', qty: 9 }] },
  ];
  it('counts confirmed orders, finished goods only, one demand per order and item', () => {
    const d = demandsFromOrders(orders, items, '2026-11-23');
    expect(d).toEqual([{ id: 'so-o1-g', item: 'g', qty: 25, due: '2026-12-10', source: 'SO', ref: 'DH-1 · A' }]);
  });
});
