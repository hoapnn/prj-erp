// Payroll rules (HR): personal income tax brackets, insurance with its ceilings, deductions and net pay.
import { describe, expect, it } from 'vitest';
import { RULES, annualEntitlement, isWorkDay, monthRange, payslip, pit, workDays, yearsOfService } from '../../src/modules/hr/data/calc';

describe('pit — progressive brackets (law 109/2025/QH15, 5 brackets)', () => {
  it('is zero at or below zero taxable income', () => {
    expect(pit(0)).toBe(0);
    expect(pit(-5_000_000)).toBe(0);
  });
  it('taxes each slice at its own rate', () => {
    expect(pit(10_000_000)).toBe(500_000); // 10M × 5%
    expect(pit(30_000_000)).toBe(2_500_000); // + 20M × 10%
    expect(pit(40_000_000)).toBe(4_500_000); // + 10M × 20%
    expect(pit(100_000_000)).toBe(20_500_000); // + 30M × 20% + 40M × 30%
  });
  it('applies the top rate above the last limit', () => {
    expect(pit(150_000_000)).toBe(20_500_000 + 50_000_000 * 0.35);
  });
  it('rounds to whole dong', () => {
    expect(pit(1_234_567)).toBe(61_728); // 61 728.35
  });
  it('takes custom brackets (rules are editable)', () => {
    expect(pit(20_000_000, [{ upTo: null, rate: 10 }])).toBe(2_000_000);
  });
});

describe('payslip', () => {
  const base = { salary: 30_000_000, allowance: 0, dependents: 1, contract: 'indefinite' };

  it('computes insurance, deductions, tax and net for a full month', () => {
    const p = payslip(base, 0);
    expect(p.emp).toEqual({ bhxh: 2_400_000, bhyt: 450_000, bhtn: 300_000 });
    expect(p.insEmp).toBe(3_150_000);
    expect(p.er).toEqual({ bhxh: 5_250_000, bhyt: 900_000, bhtn: 300_000 });
    expect(p.insEr).toBe(6_450_000);
    expect(p.deduction).toBe(21_700_000);
    expect(p.taxable).toBe(5_150_000);
    expect(p.tax).toBe(257_500);
    expect(p.net).toBe(26_592_500);
    expect(p.cost).toBe(36_450_000);
  });
  it('caps social and health insurance at 20 × base salary, unemployment at 20 × regional minimum', () => {
    const p = payslip({ ...base, salary: 120_000_000 }, 0);
    expect(p.emp.bhxh).toBe(RULES.capSi * 0.08);
    expect(p.emp.bhyt).toBe(RULES.capSi * 0.015);
    expect(p.emp.bhtn).toBe(RULES.capUi * 0.01);
  });
  it('pays unpaid days pro rata over the standard 22 days', () => {
    const p = payslip({ ...base, salary: 22_000_000 }, 2);
    expect(p.paidDays).toBe(20);
    expect(p.salary).toBe(20_000_000);
  });
  it('takes no insurance from a probation contract', () => {
    const p = payslip({ ...base, contract: 'probation' }, 0);
    expect(p.insEmp).toBe(0);
    expect(p.insEr).toBe(0);
  });
  it('adds the allowance to gross and never makes taxable income negative', () => {
    const p = payslip({ salary: 10_000_000, allowance: 1_000_000, dependents: 2, contract: 'indefinite' }, 0);
    expect(p.gross).toBe(11_000_000);
    expect(p.taxable).toBe(0);
    expect(p.tax).toBe(0);
  });
  it('net + employee insurance + tax always equals gross', () => {
    for (const salary of [8e6, 25e6, 47e6, 90e6, 250e6]) {
      const p = payslip({ ...base, salary }, 1);
      expect(p.net + p.insEmp + p.tax).toBe(p.gross);
    }
  });
});

describe('calendar rules', () => {
  it('counts working days without weekends and public holidays', () => {
    expect(workDays('2026-11-23', '2026-11-29')).toBe(5);
    expect(workDays('2026-09-01', '2026-09-30')).toBe(21); // 22 weekdays less 2 Sep
    expect(isWorkDay('2026-09-02')).toBe(false);
    expect(isWorkDay('2026-11-28')).toBe(false); // Saturday
  });
  it('gives the first and last day of a month', () => {
    expect(monthRange('2026-02')).toEqual(['2026-02-01', '2026-02-28']);
    expect(monthRange('2028-02')).toEqual(['2028-02-01', '2028-02-29']);
  });
  it('counts the anniversary as a full year of service', () => {
    expect(yearsOfService('2021-11-23', '2026-11-23')).toBe(5);
    expect(yearsOfService('2021-11-24', '2026-11-23')).toBe(4);
    expect(yearsOfService('2027-01-01', '2026-11-23')).toBe(0);
  });
  it('adds one day of annual leave every 5 years (Labour Code art. 113)', () => {
    expect(annualEntitlement('2024-03-01', '2026-11-23')).toBe(12);
    expect(annualEntitlement('2021-11-23', '2026-11-23')).toBe(13);
    expect(annualEntitlement('2016-11-23', '2026-11-23')).toBe(14);
  });
});
