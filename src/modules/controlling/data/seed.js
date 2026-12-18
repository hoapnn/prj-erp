// Sample data: six cost centres with annual budgets by category, postings so far this year, a shared pool to allocate,
// profitability rows and three products to cost.
import { TODAY_ISO } from '../../../platform/format';

const EMPTY = { centres: [], budgets: [], postings: [], profit: [], products: [], rates: { labour: 90000, machine: 150000, overheadPct: 18 }, settings: { warnAt: 0.9, tolerance: 0, year: TODAY_ISO.slice(0, 4) }, pools: [], allocations: [] };

export function seedControlling(tenantId) {
  if (tenantId !== 'vvs') return EMPTY;
  const y = TODAY_ISO.slice(0, 4);
  const centres = [
    { id: 'cc-prod', code: 'CC-100', name: 'Production', owner: 'u-quan', headcount: 38, area: 1200 }, { id: 'cc-sales', code: 'CC-200', name: 'Sales & Marketing', owner: 'u-trang', headcount: 14, area: 150 },
    { id: 'cc-log', code: 'CC-300', name: 'Warehouse & Delivery', owner: 'u-nam', headcount: 12, area: 800 }, { id: 'cc-svc', code: 'CC-400', name: 'Field Service', owner: 'u-long', headcount: 9, area: 60 },
    { id: 'cc-rd', code: 'CC-500', name: 'R&D', owner: 'u-hieu', headcount: 8, area: 120 }, { id: 'cc-adm', code: 'CC-900', name: 'Administration', owner: 'u-thinh', headcount: 6, area: 90 },
  ];
  const cats = ['materials', 'payroll', 'travel', 'marketing', 'utilities'];
  const plan = { 'cc-prod': [3600000000, 2400000000, 60000000, 0, 360000000], 'cc-sales': [0, 1200000000, 240000000, 900000000, 24000000], 'cc-log': [120000000, 700000000, 90000000, 0, 180000000], 'cc-svc': [200000000, 540000000, 150000000, 0, 36000000], 'cc-rd': [300000000, 640000000, 60000000, 0, 48000000], 'cc-adm': [0, 520000000, 40000000, 0, 120000000] };
  const budgets = centres.flatMap((c) => cats.map((k, i) => ({ id: `b-${c.id}-${k}`, centre: c.id, category: k, year: y, amount: plan[c.id][i] }))).filter((b) => b.amount > 0);
  const P = (n, centre, category, amount, kind = 'actual', text = '') => ({ id: `p${n}`, date: `${y}-${String(1 + (n % 9)).padStart(2, '0')}-15`, centre, category, amount, kind, ref: `JE-${String(n).padStart(4, '0')}`, text });
  const postings = [
    P(1, 'cc-prod', 'materials', 2500000000), P(2, 'cc-prod', 'payroll', 1800000000), P(3, 'cc-prod', 'utilities', 300000000), P(4, 'cc-sales', 'marketing', 760000000), P(5, 'cc-sales', 'payroll', 900000000), P(6, 'cc-sales', 'travel', 235000000),
    P(7, 'cc-log', 'payroll', 520000000), P(8, 'cc-log', 'utilities', 120000000), P(9, 'cc-svc', 'travel', 60000000), P(10, 'cc-svc', 'materials', 90000000), P(11, 'cc-rd', 'payroll', 480000000), P(12, 'cc-adm', 'payroll', 390000000), P(13, 'cc-adm', 'utilities', 80000000),
    P(14, 'cc-sales', 'marketing', 120000000, 'commitment', 'Autumn fair booth (PO)'), P(15, 'cc-prod', 'materials', 700000000, 'commitment', 'Open purchase orders'),
  ];
  const profit = [
    ...['Gateway', 'Tracker', 'Service'].flatMap((p, i) => ['South', 'Central', 'North'].map((rg, j) => ({ id: `pf${i}${j}`, product: p, region: rg, revenue: [900, 600, 450][i] * [1, 0.45, 0.6][j] * 1000000, cogs: [610, 330, 150][i] * [1, 0.45, 0.6][j] * 1000000 }))),
  ];
  const products = [
    { id: 'pr1', sku: 'GW-G2', name: 'VVS Gateway G2', material: 1450000, labourHours: 1.2, machineHours: 0.8, scrapPct: 2, price: 3290000 },
    { id: 'pr2', sku: 'TR-T1', name: 'Cold-chain tracker T1', material: 820000, labourHours: 0.7, machineHours: 0.5, scrapPct: 3, price: 1790000 },
    { id: 'pr3', sku: 'SV-AMC', name: 'AMC service pack', material: 120000, labourHours: 6, machineHours: 0, scrapPct: 0, price: 1350000 },
  ];
  return { ...EMPTY, centres, budgets, postings, profit, products, pools: [{ id: 'pool1', name: 'Factory rent and utilities', amount: 600000000, driver: 'area', receivers: ['cc-prod', 'cc-log', 'cc-svc', 'cc-rd'] }, { id: 'pool2', name: 'IT and office services', amount: 240000000, driver: 'headcount', receivers: ['cc-prod', 'cc-sales', 'cc-log', 'cc-svc', 'cc-rd'] }] };
}
