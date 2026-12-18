// Sample data: a small distribution warehouse (zones A/B/C), lots with expiry, a few orders and shipments, two trucks.
import { TODAY_ISO, addDays } from '../../../platform/format';

const d = (n) => addDays(TODAY_ISO, n);
const EMPTY = { items: [], locations: [], stock: [], moves: [], orders: [], shipments: [], vehicles: [], trips: [], counts: [], lastCounted: {}, depot: { lat: 10.8, lng: 106.7 }, settings: { countLimit: 2000000, rule: 'fefo' } };

export function seedLogistics(tenantId) {
  if (tenantId !== 'vvs') return EMPTY;
  const items = [
    { kg: 0.6, m3: 0.004, sku: 'NUT-GRN', name: 'Green tea 500 g', abc: 'A', cost: 85000, annualValue: 900000000, shelfDays: 540 },
    { kg: 1.1, m3: 0.004, sku: 'NUT-COF', name: 'Coffee beans 1 kg', abc: 'A', cost: 190000, annualValue: 700000000, shelfDays: 365 },
    { kg: 0.5, m3: 0.004, sku: 'NUT-HNY', name: 'Honey 350 ml', abc: 'B', cost: 120000, annualValue: 150000000, shelfDays: 720 },
    { kg: 0.2, m3: 0.004, sku: 'PKG-BOX', name: 'Gift box', abc: 'C', cost: 15000, annualValue: 20000000, shelfDays: 0 },
  ];
  const locations = ['A', 'B', 'C'].flatMap((z) => [1, 2, 3].map((n) => ({ id: `${z}-0${n}`, code: `${z}-0${n}`, zone: z, aisle: z, rack: n, capacity: z === 'C' ? 600 : 300 })));
  const stock = [
    { id: 's1', sku: 'NUT-GRN', lot: 'L24-0910', loc: 'A-01', qty: 120, expiry: d(30), receivedOn: d(-200), status: 'ok' },
    { id: 's2', sku: 'NUT-GRN', lot: 'L24-1105', loc: 'A-02', qty: 200, expiry: d(300), receivedOn: d(-20), status: 'ok' },
    { id: 's3', sku: 'NUT-COF', lot: 'L24-1001', loc: 'A-03', qty: 90, expiry: d(150), receivedOn: d(-60), status: 'ok' },
    { id: 's4', sku: 'NUT-COF', lot: 'L24-1120', loc: 'A-03', qty: 60, expiry: d(330), receivedOn: d(-3), status: 'quarantine' },
    { id: 's5', sku: 'NUT-HNY', lot: 'L24-0801', loc: 'B-01', qty: 150, expiry: d(400), receivedOn: d(-100), status: 'ok' },
    { id: 's6', sku: 'PKG-BOX', lot: 'L24-0701', loc: 'C-01', qty: 400, expiry: null, receivedOn: d(-130), status: 'ok' },
  ];
  const moves = stock.map((s) => ({ id: `m-${s.id}`, type: 'receipt', lot: s.lot, sku: s.sku, qty: s.qty, at: s.receivedOn, ref: `GRN-${s.lot}`, party: 'Supplier' }));
  moves.push({ id: 'm-x1', type: 'ship', lot: 'L24-0910', sku: 'NUT-GRN', qty: 80, at: d(-10), ref: 'SH-0001', party: 'Minh Long Logistics' });
  const orders = [
    { id: 'so1', geo: { lat: 10.95, lng: 106.82 }, number: 'SO-1001', customer: 'Dong Nam Retail', status: 'open', lines: [{ sku: 'NUT-GRN', qty: 150 }, { sku: 'PKG-BOX', qty: 50 }] },
    { id: 'so2', geo: { lat: 10.73, lng: 106.72 }, number: 'SO-1002', customer: 'Hoa Sen Cold Storage', status: 'open', lines: [{ sku: 'NUT-GRN', qty: 100 }, { sku: 'NUT-HNY', qty: 40 }] },
    { id: 'so3', geo: { lat: 10.98, lng: 106.65 }, number: 'SO-1003', customer: 'An Phu Foods', status: 'open', lines: [{ sku: 'NUT-COF', qty: 120 }] },
  ];
  const sh = (o) => ({ status: 'planned', trip: null, complete: true, pod: null, deliveredAt: null, ...o });
  const shipments = [
    sh({ id: 'sh1', number: 'SH-0002', customer: 'Dong Nam Retail', geo: { lat: 10.95, lng: 106.82 }, kg: 220, m3: 1.4, promised: `${d(1)}T17:00` }),
    sh({ id: 'sh2', number: 'SH-0003', customer: 'Hoa Sen Cold Storage', geo: { lat: 10.73, lng: 106.72 }, kg: 180, m3: 1.1, promised: `${d(1)}T12:00` }),
    sh({ id: 'sh3', number: 'SH-0004', customer: 'An Phu Foods', geo: { lat: 10.98, lng: 106.65 }, kg: 420, m3: 2.6, promised: `${d(2)}T17:00` }),
    sh({ id: 'sh4', number: 'SH-0005', customer: 'Minh Long Logistics', geo: { lat: 10.85, lng: 106.77 }, kg: 900, m3: 5.5, promised: `${d(2)}T09:00` }),
  ];
  const vehicles = [
    { id: 'v1', plate: '51C-123.45', driver: 'u-nam', maxKg: 1000, maxM3: 6, carrier: 'own' },
    { id: 'v2', plate: '51D-678.90', driver: 'u-long', maxKg: 500, maxM3: 3, carrier: 'own' },
    { id: 'v3', plate: '3PL Express', driver: null, maxKg: 3000, maxM3: 18, carrier: '3pl' },
  ];
  return { ...EMPTY, items, locations, stock, moves, orders, shipments, vehicles, lastCounted: { 'NUT-GRN': d(-40), 'NUT-COF': d(-10), 'NUT-HNY': d(-50), 'PKG-BOX': d(-200) } };
}
