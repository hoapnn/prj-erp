// Sample warehouse: 24 months of finance facts (growing, with a season and one bad month), sales by region / channel /
// product, eight customers for risk scoring, and a staged batch that holds two rows the ETL must reject.
import { TODAY_ISO } from '../../../platform/format';

const EMPTY = { monthly: [], sales: [], customers: [], staged: [], etl: [], feed: [], batch: 0, kpiTargets: { ccc: 60, otif: 95, turnover: 8 } };
const SEASON = [0.9, 0.8, 1, 1, 1.05, 1.05, 1, 1.1, 1.1, 1.15, 1.25, 1.4];

export function seedInsight(tenantId) {
  if (tenantId !== 'vvs') return EMPTY;
  const [y, m] = TODAY_ISO.split('-').map(Number);
  const monthly = Array.from({ length: 24 }, (_, i) => {
    const k = 24 - 1 - i;
    const d = new Date(Date.UTC(y, m - 1 - k, 1));
    const base = 900000000 * (1 + (i * 0.025)) * SEASON[d.getUTCMonth()];
    const revenue = Math.round(i === 20 ? base * 0.45 : base);
    const cogs = Math.round(revenue * (0.64 - i * 0.001));
    return { month: d.toISOString().slice(0, 7), revenue, cogs, inventory: Math.round(cogs * 0.9), receivables: Math.round(revenue * 1.35), payables: Math.round(cogs * 0.75) };
  });
  const regions = { South: 0.55, Central: 0.2, North: 0.25 };
  const channels = { Direct: 0.5, Dealer: 0.35, Online: 0.15 };
  const products = { Gateway: 0.5, Tracker: 0.3, Service: 0.2 };
  const last = monthly[monthly.length - 1];
  const sales = [];
  for (const [r, a] of Object.entries(regions)) for (const [c, b] of Object.entries(channels)) for (const [p, e] of Object.entries(products)) sales.push({ key: `${last.month}|${r}|${c}|${p}`, month: last.month, region: r, channel: c, product: p, amount: Math.round(last.revenue * a * b * e) });
  const cu = (id, name, limit, balance, avgOverdueDays, daysSinceOrder, usualGap, orders, disputes = 0) => ({ id, name, limit, balance, avgOverdueDays, daysSinceOrder, usualGap, orders, disputes });
  const customers = [
    cu('c1', 'Minh Long Logistics', 500000000, 180000000, 2, 12, 30, [8, 9, 9, 10, 10, 11]), cu('c2', 'An Phu Foods', 300000000, 290000000, 18, 40, 30, [9, 9, 8, 6, 4, 2]),
    cu('c3', 'Dong Nam Retail', 200000000, 60000000, 0, 20, 25, [5, 6, 6, 7, 7, 8]), cu('c4', 'Hoa Sen Cold Storage', 150000000, 160000000, 35, 75, 30, [6, 5, 4, 2, 1, 0], 2),
    cu('c5', 'Thanh Cong Garment', 400000000, 120000000, 5, 28, 30, [7, 7, 8, 7, 8, 8]), cu('c6', 'Viet Pack', 120000000, 30000000, 1, 10, 20, [4, 4, 5, 5, 5, 6]),
    cu('c7', 'Song Hong Trading', 80000000, 85000000, 28, 55, 30, [3, 3, 2, 2, 1, 1], 1), cu('c8', 'Nam Viet Steel', 600000000, 250000000, 8, 33, 30, [10, 9, 10, 9, 10, 9]),
  ];
  const b = (i, region, channel, product, amount) => ({ key: `n${i}`, month: last.month, region, channel, product, amount });
  const staged = [b(1, 'South', 'Online', 'Gateway', 12000000), b(2, 'North', 'Dealer', 'Tracker', 8000000), b(3, 'Central', '', 'Service', 5000000), b(4, 'South', 'Direct', 'Gateway', -4000000), b(5, 'North', 'Direct', 'Service', 9000000)];
  return { ...EMPTY, monthly, sales, customers, staged, etl: [{ id: 'e0', at: `${TODAY_ISO}T02:00`, source: 'finance, sales', rows: 27, loaded: 27, rejected: 0 }] };
}
