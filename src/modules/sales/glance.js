// What Sales shows on Home: open orders and the ones past their delivery date.
import { useMemo } from 'react';
import { TODAY_ISO } from '../../platform/format';
import { useAccess } from '../../platform/store';
import { salesReport } from './report';
import { useOrders } from './store';

export function useGlance() {
  const access = useAccess();
  const orders = useOrders();
  const r = useMemo(() => salesReport(orders, { range: 'all', today: TODAY_ISO }), [orders]);
  if (!access.can('sales', 'orders')) return [];
  const { openCount, overdueCount } = r.kpi;
  return [{ id: 'sales-open', label: 'home.glance.salesOpen', value: openCount, note: overdueCount ? { key: 'home.glance.late', params: { count: overdueCount } } : null, warn: overdueCount > 0, page: 'sales-orders' }];
}
