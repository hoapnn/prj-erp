// Vietnam payroll rules for the 2026 tax year (all editable in HR → Payroll → Rules, so a change in law
// never needs a new release): PIT law 109/2025/QH15 (5 brackets; 15.5M + 6.2M per dependent deductions),
// SI/HI ceiling 20 × statutory base salary (2.53M from July 2026 → 50.6M), UI ceiling 20 × regional minimum
// wage (region I 5.31M → 106.2M). Employee 10.5%, employer 21.5%.
export const RULES = {
  stdDays: 22,
  employee: { bhxh: 8, bhyt: 1.5, bhtn: 1 },
  employer: { bhxh: 17.5, bhyt: 3, bhtn: 1 },
  capSi: 50600000,
  capUi: 106200000,
  selfDeduction: 15500000,
  dependentDeduction: 6200000,
  brackets: [
    { upTo: 10000000, rate: 5 },
    { upTo: 30000000, rate: 10 },
    { upTo: 60000000, rate: 20 },
    { upTo: 100000000, rate: 30 },
    { upTo: null, rate: 35 },
  ],
};

export const LEAVE_TYPES = {
  annual: { paid: true, counts: true },
  sick: { paid: false, social: true }, // paid by social insurance, not the company
  unpaid: { paid: false },
  wedding: { paid: true, limit: 3 },
  bereavement: { paid: true, limit: 3 },
  maternity: { paid: false, social: true },
};

export const HOLIDAYS = ['2026-01-01', '2026-04-27', '2026-04-30', '2026-05-01', '2026-09-02'];

const iso = (d) => d.toISOString().slice(0, 10);
const at = (s) => new Date(`${s}T00:00:00Z`);
/** Working days (Mon–Fri, minus holidays) between two dates, inclusive */
export function workDays(from, to, holidays = HOLIDAYS) {
  let n = 0;
  for (let d = at(from); d <= at(to); d = new Date(d.getTime() + 864e5)) {
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6 && !holidays.includes(iso(d))) n += 1;
  }
  return n;
}
export const isWorkDay = (s, holidays = HOLIDAYS) => workDays(s, s, holidays) === 1;
export const monthRange = (ym) => [`${ym}-01`, iso(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)))];
/** Whole calendar years from the joining date: the anniversary itself counts (365.25-day years missed it) */
export function yearsOfService(joined, on) {
  const [y1, m1, d1] = joined.split('-').map(Number);
  const [y2, m2, d2] = on.split('-').map(Number);
  return Math.max(0, y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0));
}
/** 12 days a year, +1 for every 5 years of service (Labour Code 2019, art. 113) */
export const annualEntitlement = (joined, on) => 12 + Math.floor(yearsOfService(joined, on) / 5);

/** Income tax on monthly taxable income */
export function pit(taxable, brackets = RULES.brackets) {
  let prev = 0;
  let tax = 0;
  for (const b of brackets) {
    const top = b.upTo ?? Infinity;
    if (taxable > prev) tax += ((Math.min(taxable, top) - prev) * b.rate) / 100;
    prev = top;
  }
  return Math.round(tax);
}

/** One employee's payslip for a month. `unpaidDays` = working days the company doesn't pay. */
export function payslip(profile, unpaidDays, rules = RULES) {
  const std = rules.stdDays;
  const paidDays = Math.max(0, std - unpaidDays);
  const salary = Math.round((profile.salary * paidDays) / std);
  const gross = salary + (profile.allowance || 0);
  const insured = profile.contract !== 'probation'; // probation isn't a labour contract: no SI/HI/UI
  const insuredBase = profile.siSalary > 0 ? profile.siSalary : profile.salary; // mức lương đóng BHXH ghi trong hồ sơ; trống thì lấy lương cơ bản
  const si = Math.min(insuredBase, rules.capSi);
  const ui = Math.min(insuredBase, rules.capUi);
  const e = rules.employee;
  const r = rules.employer;
  const emp = insured ? { bhxh: Math.round((si * e.bhxh) / 100), bhyt: Math.round((si * e.bhyt) / 100), bhtn: Math.round((ui * e.bhtn) / 100) } : { bhxh: 0, bhyt: 0, bhtn: 0 };
  const er = insured ? { bhxh: Math.round((si * r.bhxh) / 100), bhyt: Math.round((si * r.bhyt) / 100), bhtn: Math.round((ui * r.bhtn) / 100) } : { bhxh: 0, bhyt: 0, bhtn: 0 };
  const insEmp = emp.bhxh + emp.bhyt + emp.bhtn;
  const insEr = er.bhxh + er.bhyt + er.bhtn;
  const deduction = rules.selfDeduction + (profile.dependents || 0) * rules.dependentDeduction;
  const taxable = Math.max(0, gross - insEmp - deduction);
  const tax = pit(taxable, rules.brackets);
  return { base: profile.salary, insuredBase: insured ? Math.min(insuredBase, rules.capSi) : 0, allowance: profile.allowance || 0, std, paidDays, unpaidDays, salary, gross, emp, er, insEmp, insEr, deduction, taxable, tax, net: gross - insEmp - tax, cost: gross + insEr };
}

/** Working days a leave request takes inside a date range */
export function leaveDaysIn(l, from, to, holidays) {
  const a = l.from > from ? l.from : from;
  const b = l.to < to ? l.to : to;
  if (a > b) return 0;
  return l.half && l.from === l.to ? 0.5 : workDays(a, b, holidays);
}

/** Payroll for a month: every active employee on pay, with unpaid leave and a late start taken off */
export function computeRun(users, profiles, leave, month, rules, holidays) {
  const [from, to] = monthRange(month);
  const slips = {};
  for (const u of users.filter((x) => x.status === 'active' && x.joined <= to && profiles[x.id]?.salary > 0)) {
    const unpaidLeave = leave.filter((l) => l.user === u.id && l.status === 'approved' && !LEAVE_TYPES[l.type].paid).reduce((s, l) => s + leaveDaysIn(l, from, to, holidays), 0);
    const notYet = u.joined > from ? workDays(from, u.joined > to ? to : new Date(new Date(`${u.joined}T00:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10), holidays) : 0;
    slips[u.id] = payslip(profiles[u.id], Math.min(rules.stdDays, unpaidLeave + notYet), rules);
  }
  return slips;
}
export const runTotals = (run) => {
  const l = Object.values(run.slips);
  const sum = (k) => l.reduce((s, x) => s + x[k], 0);
  return { count: l.length, gross: sum('gross'), net: sum('net'), tax: sum('tax'), insEmp: sum('insEmp'), insEr: sum('insEr'), cost: sum('cost') };
};

