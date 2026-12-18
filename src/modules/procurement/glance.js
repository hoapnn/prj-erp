// What Purchasing shows on Home: late orders and what is owed to vendors.
import { useMemo } from 'react';
import { TODAY_ISO, fmtMoney } from '../../platform/format';
import { useAccess, useMasterData } from '../../platform/store';
import { procurementReport } from './report';
import { poTotals, useBills, useProc, useToBase } from './store';

export function useGlance() {
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const orders = useProc((s) => s.orders);
  const bills = useBills();
  const r = useMemo(() => procurementReport({ orders, bills, requests: [], total: (o) => poTotals(o).total, toBase, today: TODAY_ISO }), [orders, bills, toBase]);
  if (!access.can('procurement', 'orders')) return [];
  return [
    { id: 'proc-late', label: 'home.glance.procurementLate', value: r.late.length, note: r.awaitingApproval ? { key: 'home.glance.awaiting', params: { count: r.awaitingApproval } } : null, warn: r.late.length > 0, page: 'procurement-orders' },
    ...(access.can('procurement', 'bills') ? [{ id: 'proc-owed', label: 'home.glance.procurementOwed', value: fmtMoney(r.owed, md.business.currency), note: r.overdue > 0 ? { key: 'home.glance.overdueOf', params: { value: fmtMoney(r.overdue, md.business.currency) } } : null, warn: r.overdue > 0, page: 'procurement-bills' }] : []),
  ];
}
