// Sample HR data. Names, titles, departments and managers come from the platform user directory; HR keeps
// what only HR knows: pay, contract, dependants. Salaries are gross VND per month.
import { isWorkDay } from './calc';

const P = (salary, o = {}) => ({ salary, allowance: 0, contract: 'indefinite', contractEnd: '', dependents: 0, bank: 'Vietcombank', taxCode: '', ...o });
const VVS_PROFILES = {
  'u-minh': P(120000000, { allowance: 10000000, dependents: 2 }),
  ava: P(65000000, { allowance: 5000000, dependents: 1 }),
  marcus: P(38000000, { allowance: 2000000, dependents: 1 }),
  lena: P(28000000, { allowance: 1000000 }),
  diego: P(26000000, { allowance: 1000000, bank: 'Techcombank' }),
  'u-qanh': P(14000000, { contract: 'probation', contractEnd: '2027-01-20' }),
  'u-huy': P(25000000),
  'u-khoa': P(32000000, { allowance: 2000000, dependents: 1 }),
  'u-linh': P(15000000, { contract: 'fixed', contractEnd: '2027-03-31' }),
  'u-tuan': P(14000000, { contract: 'fixed', contractEnd: '2027-02-16', bank: 'ACB' }),
  'u-vy': P(35000000, { allowance: 2000000 }),
  'u-ngoc': P(16000000, { contract: 'fixed', contractEnd: '2027-06-30' }),
  'u-bao': P(110000000, { allowance: 8000000, dependents: 2 }),
  'u-long': P(30000000, { allowance: 1000000 }),
  'u-nam': P(28000000, { contract: 'fixed', contractEnd: '2027-01-07' }),
  'u-mai': P(38000000, { allowance: 1000000, dependents: 1 }),
  'u-trang': P(55000000, { allowance: 3000000, dependents: 2 }),
  'u-hieu': P(22000000),
  'u-son': P(20000000, { contract: 'probation', contractEnd: '2027-01-24' }),
  'u-han': P(45000000, { allowance: 2000000, dependents: 1 }),
  'u-thu': P(17000000, { contract: 'fixed', contractEnd: '2026-12-31' }),
  'u-thinh': P(50000000, { allowance: 3000000, dependents: 1 }),
  'u-quan': P(20000000, { dependents: 1 }),
};
const L = (id, user, type, from, to, days, status, extra = {}) => ({ id, user, type, from, to, days, half: false, reason: '', status, createdAt: from, ...extra });
const VVS_LEAVE = [
  L('l1', 'ava', 'annual', '2026-08-03', '2026-08-07', 5, 'approved', { reason: 'Family trip', decidedBy: 'u-minh' }),
  L('l2', 'lena', 'sick', '2026-11-10', '2026-11-11', 2, 'approved', { reason: 'Flu', decidedBy: 'ava' }),
  L('l3', 'marcus', 'annual', '2026-11-19', '2026-11-20', 2, 'approved', { decidedBy: 'ava' }),
  L('l4', 'diego', 'annual', '2026-12-07', '2026-12-09', 3, 'pending', { reason: 'Visiting family in Da Nang', createdAt: '2026-11-20' }),
  L('l5', 'u-nam', 'annual', '2026-11-25', '2026-11-27', 3, 'pending', { reason: 'Moving house', createdAt: '2026-11-22' }),
  L('l6', 'u-linh', 'unpaid', '2026-10-12', '2026-10-12', 1, 'approved', { reason: 'Personal errand', decidedBy: 'u-khoa' }),
  L('l7', 'u-tuan', 'annual', '2026-11-23', '2026-11-23', 1, 'approved', { reason: 'Dentist', decidedBy: 'u-khoa' }),
];

const SETS = { vvs: { profiles: VVS_PROFILES, leave: VVS_LEAVE } };
export const seedHr = (tenantId) => JSON.parse(JSON.stringify(SETS[tenantId] || { profiles: {}, leave: [] }));

// Deterministic sample timesheet: everyone active clocks in around 9:00 and out around 18:00 on working days
const h = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function seedAttendance(users, leave, from, to) {
  const out = {};
  const off = (u, d) => leave.some((l) => l.user === u && l.status === 'approved' && l.from <= d && d <= l.to);
  for (const u of users.filter((x) => x.status === 'active')) {
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d = new Date(d.getTime() + 864e5)) {
      const day = d.toISOString().slice(0, 10);
      if (!isWorkDay(day) || day < u.joined || off(u.id, day)) continue;
      const x = h(u.id + day);
      const late = x % 11 === 0 ? 20 + (x % 40) : 0;
      out[`${u.id}|${day}`] = [hm(8 * 60 + 40 + (x % 20) + late), hm(17 * 60 + 30 + (x % 45))];
    }
  }
  return out;
}
