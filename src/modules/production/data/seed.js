// Sample data of the demo company: Vạn Vật Số assembles its IoT gateway and sensor node in Binh Duong.
import { TODAY_ISO, addDays } from '../../../platform/format';

const op = (seq, wc, name, extra = {}) => ({ seq, wc, name, planMin: 0, actualMin: 0, shiftMin: 0, downMin: 0, produced: 0, good: 0, status: 'todo', ...extra });

export function seedProduction(tenantId) {
  if (tenantId !== 'vvs') return { items: [], boms: [], ecns: [], workCenters: [], routings: [], demands: [], orders: [], downtime: [], plans: [] };
  const d = (n) => addDays(TODAY_ISO, n);
  const items = [
    { id: 'i-g1', sku: 'GW-G1', name: 'VVS Gateway G1', kind: 'fg', uom: 'pcs', onHand: 12, onOrder: 0, safety: 10, lead: 3, stdCost: 0 },
    { id: 'i-s2', sku: 'SN-S2', name: 'Sensor node S2', kind: 'fg', uom: 'pcs', onHand: 40, onOrder: 0, safety: 20, lead: 2, stdCost: 0 },
    { id: 'i-pg', sku: 'PCB-G', name: 'Gateway mainboard (SMT)', kind: 'sfg', uom: 'pcs', onHand: 30, onOrder: 0, safety: 0, lead: 2, lot: 50, stdCost: 0 },
    { id: 'i-ps', sku: 'PCB-S', name: 'Sensor board (SMT)', kind: 'sfg', uom: 'pcs', onHand: 60, onOrder: 0, safety: 0, lead: 2, lot: 100, stdCost: 0 },
    { id: 'i-mcu', sku: 'RM-MCU', name: 'MCU ARM Cortex-M4', kind: 'rm', uom: 'pcs', onHand: 150, onOrder: 200, safety: 50, lead: 21, stdCost: 62000, minQty: 100 },
    { id: 'i-lte', sku: 'RM-LTE', name: 'LTE Cat-1 module', kind: 'rm', uom: 'pcs', onHand: 40, onOrder: 0, safety: 20, lead: 28, stdCost: 180000, minQty: 50 },
    { id: 'i-eg', sku: 'RM-ENC-G', name: 'Gateway enclosure', kind: 'rm', uom: 'pcs', onHand: 90, onOrder: 0, safety: 20, lead: 14, stdCost: 45000, lot: 50 },
    { id: 'i-es', sku: 'RM-ENC-S', name: 'Sensor enclosure', kind: 'rm', uom: 'pcs', onHand: 300, onOrder: 0, safety: 50, lead: 14, stdCost: 18000, lot: 100 },
    { id: 'i-psu', sku: 'RM-PSU', name: '12 V power supply', kind: 'rm', uom: 'pcs', onHand: 60, onOrder: 0, safety: 20, lead: 10, stdCost: 38000, lot: 20 },
    { id: 'i-ant', sku: 'RM-ANT', name: 'Antenna 4G', kind: 'rm', uom: 'pcs', onHand: 100, onOrder: 0, safety: 40, lead: 10, stdCost: 12000 },
    { id: 'i-sens', sku: 'RM-SENS', name: 'Temperature / humidity chip', kind: 'rm', uom: 'pcs', onHand: 400, onOrder: 0, safety: 100, lead: 14, stdCost: 28000, lot: 100 },
    { id: 'i-bat', sku: 'RM-BAT', name: 'Battery 3.6 V 2.6 Ah', kind: 'rm', uom: 'pcs', onHand: 320, onOrder: 0, safety: 80, lead: 14, stdCost: 25000, lot: 100 },
    { id: 'i-pas', sku: 'RM-PAS', name: 'Passive components kit', kind: 'rm', uom: 'kit', onHand: 500, onOrder: 0, safety: 100, lead: 7, stdCost: 9000, lot: 100 },
    { id: 'i-scr', sku: 'RM-SCR', name: 'Screw M2.5', kind: 'rm', uom: 'pcs', onHand: 9000, onOrder: 0, safety: 2000, lead: 5, stdCost: 400, lot: 1000 },
  ];
  const boms = [
    { id: 'b-g1', item: 'i-g1', version: 2, status: 'active', note: 'Rev B with LTE Cat-1', lines: [{ item: 'i-pg', qty: 1 }, { item: 'i-lte', qty: 1 }, { item: 'i-eg', qty: 1 }, { item: 'i-psu', qty: 1 }, { item: 'i-ant', qty: 2, scrap: 2 }, { item: 'i-scr', qty: 8, scrap: 5 }] },
    { id: 'b-g1-1', item: 'i-g1', version: 1, status: 'obsolete', note: 'Rev A, 3G module', lines: [{ item: 'i-pg', qty: 1 }, { item: 'i-eg', qty: 1 }, { item: 'i-psu', qty: 1 }] },
    { id: 'b-pg', item: 'i-pg', version: 1, status: 'active', note: '', lines: [{ item: 'i-mcu', qty: 1, scrap: 1 }, { item: 'i-pas', qty: 1 }] },
    { id: 'b-s2', item: 'i-s2', version: 1, status: 'active', note: '', lines: [{ item: 'i-ps', qty: 1 }, { item: 'i-bat', qty: 1 }, { item: 'i-es', qty: 1 }, { item: 'i-scr', qty: 4, scrap: 5 }] },
    { id: 'b-ps', item: 'i-ps', version: 1, status: 'active', note: '', lines: [{ item: 'i-mcu', qty: 1, scrap: 1 }, { item: 'i-sens', qty: 1 }, { item: 'i-pas', qty: 1 }] },
  ];
  const ecns = [
    { id: 'e1', number: 'ECN-0001', item: 'i-g1', title: 'Replace 3G module with LTE Cat-1', reason: 'Operator 3G shutdown', status: 'approved', requestedBy: 'u-bao', date: d(-40), fromVersion: 1, toVersion: 2 },
    { id: 'e2', number: 'ECN-0002', item: 'i-s2', title: 'Add second screw boss to the sensor enclosure', reason: 'Drop test failure', status: 'review', requestedBy: 'u-bao', date: d(-3), fromVersion: 1, toVersion: 2 },
  ];
  const workCenters = [
    { id: 'wc-smt', name: 'SMT line', minPerDay: 480, rate: 1200 },
    { id: 'wc-asm', name: 'Assembly', minPerDay: 480, rate: 600 },
    { id: 'wc-test', name: 'Test & burn-in', minPerDay: 480, rate: 800 },
    { id: 'wc-pack', name: 'Packing', minPerDay: 480, rate: 400 },
  ];
  const routings = [
    { id: 'r-pg', item: 'i-pg', ops: [{ seq: 10, wc: 'wc-smt', name: 'SMT placement and reflow', setup: 45, run: 1.5 }] },
    { id: 'r-ps', item: 'i-ps', ops: [{ seq: 10, wc: 'wc-smt', name: 'SMT placement and reflow', setup: 45, run: 0.8 }] },
    { id: 'r-g1', item: 'i-g1', ops: [{ seq: 10, wc: 'wc-asm', name: 'Final assembly', setup: 20, run: 6 }, { seq: 20, wc: 'wc-test', name: 'Functional test and burn-in', setup: 10, run: 8 }, { seq: 30, wc: 'wc-pack', name: 'Pack and label', setup: 0, run: 1.5 }] },
    { id: 'r-s2', item: 'i-s2', ops: [{ seq: 10, wc: 'wc-asm', name: 'Final assembly', setup: 15, run: 2.5 }, { seq: 20, wc: 'wc-test', name: 'Calibration', setup: 10, run: 3 }, { seq: 30, wc: 'wc-pack', name: 'Pack and label', setup: 0, run: 0.8 }] },
  ];
  const demands = [
    { id: 'dm1', item: 'i-g1', qty: 120, due: d(14), source: 'SO', ref: 'DH-2026-0031 · Granite Construction' },
    { id: 'dm2', item: 'i-s2', qty: 400, due: d(20), source: 'SO', ref: 'DH-2026-0034 · Vertex Labs' },
    { id: 'dm3', item: 'i-g1', qty: 80, due: d(30), source: 'Forecast', ref: 'Forecast Q1' },
  ];
  const mkOps = (item, qty, done) => (routings.find((r) => r.item === item)?.ops || []).map((o, i) => {
    const planMin = o.setup + o.run * qty;
    const f = done > i ? 1 : done === i && done > 0 ? 0.5 : 0;
    return op(o.seq, o.wc, o.name, { planMin, actualMin: Math.round(planMin * f * 1.06), shiftMin: Math.round(planMin * f * 1.25), downMin: Math.round(planMin * f * 0.07), produced: Math.round(qty * f), good: Math.round(qty * f * 0.985), status: f === 1 ? 'done' : f > 0 ? 'running' : 'todo' });
  });
  const orders = [
    { id: 'mo1', number: 'MO-0001', item: 'i-pg', qty: 100, due: d(-6), start: d(-12), status: 'done', good: 98, scrap: 2, issued: [{ item: 'i-mcu', qty: 102, cost: 64000 }, { item: 'i-pas', qty: 100, cost: 9000 }], ops: mkOps('i-pg', 100, 1), note: 'Closed last week' },
    { id: 'mo2', number: 'MO-0002', item: 'i-g1', qty: 60, due: d(5), start: d(-4), status: 'in_progress', good: 0, scrap: 0, issued: [{ item: 'i-pg', qty: 60, cost: 0 }, { item: 'i-lte', qty: 60, cost: 180000 }, { item: 'i-eg', qty: 60, cost: 45000 }, { item: 'i-psu', qty: 60, cost: 38000 }], ops: mkOps('i-g1', 60, 1), note: '' },
    { id: 'mo3', number: 'MO-0003', item: 'i-s2', qty: 200, due: d(9), start: d(2), status: 'released', good: 0, scrap: 0, issued: [], ops: mkOps('i-s2', 200, 0), note: '' },
    { id: 'mo4', number: 'MO-0004', item: 'i-ps', qty: 200, due: d(2), start: d(-1), status: 'planned', good: 0, scrap: 0, issued: [], ops: mkOps('i-ps', 200, 0), note: 'From MRP' },
  ];
  const downtime = [
    { id: 'dt1', wc: 'wc-smt', date: d(-7), min: 35, reason: 'Feeder jam' },
    { id: 'dt2', wc: 'wc-smt', date: d(-6), min: 20, reason: 'Solder paste change' },
    { id: 'dt3', wc: 'wc-test', date: d(-2), min: 50, reason: 'Fixture repair' },
    { id: 'dt4', wc: 'wc-asm', date: d(-1), min: 15, reason: 'Missing screws' },
  ];
  return { items, boms, ecns, workCenters, routings, demands, orders, downtime, plans: [] };
}
