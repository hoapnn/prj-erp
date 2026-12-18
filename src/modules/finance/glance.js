// What Finance shows on Home: what customers owe and what is overdue.
import { useMemo } from 'react';
import { TODAY_ISO, fmtMoney } from '../../platform/format';
import { useAccess, useMasterData } from '../../platform/store';
import { financeReport } from './report';
import { useFinance, useInvoices, usePayables, useToBase } from './store';

export function useGlance() {
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const invoices = useInvoices();
  const bills = usePayables();
  const payments = useFinance((s) => s.payments);
  const billPayments = useFinance((s) => s.billPayments);
  const r = useMemo(() => financeReport({ invoices, payments, bills, billPayments, toBase, today: TODAY_ISO, range: 'year' }), [invoices, payments, bills, billPayments, toBase]);
  if (!access.can('finance', 'reports')) return [];
  const money = (v) => fmtMoney(v, md.business.currency);
  const { ar, arOverdue, ap, apOverdue } = r.kpi;
  return [
    { id: 'fin-ar', label: 'home.glance.financeAr', value: money(ar), note: arOverdue > 0 ? { key: 'home.glance.overdueOf', params: { value: money(arOverdue) } } : null, warn: arOverdue > 0, page: 'finance-receivables' },
    { id: 'fin-ap', label: 'home.glance.financeAp', value: money(ap), note: apOverdue > 0 ? { key: 'home.glance.overdueOf', params: { value: money(apOverdue) } } : null, warn: apOverdue > 0, page: 'finance-payables' },
  ];
}
