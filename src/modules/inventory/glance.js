// What Inventory shows on Home: stock value, items to reorder and slow stock.
import { useMemo } from 'react';
import { TODAY_ISO, fmtMoney } from '../../platform/format';
import { useAccess, useMasterData } from '../../platform/store';
import { inventoryReport } from './report';
import { useInv } from './store';

export function useGlance() {
  const access = useAccess();
  const md = useMasterData();
  const items = useInv((s) => s.items);
  const moves = useInv((s) => s.moves);
  const warehouses = useInv((s) => s.warehouses);
  const r = useMemo(() => inventoryReport({ items, moves, warehouses, today: TODAY_ISO }), [items, moves, warehouses]);
  if (!access.can('inventory', 'stock')) return [];
  return [
    { id: 'inv-value', label: 'home.glance.inventoryValue', value: fmtMoney(r.total, md.business.currency), note: r.slow.length ? { key: 'home.glance.slow', params: { count: r.slow.length } } : null, page: 'inventory-stock' },
    { id: 'inv-reorder', label: 'home.glance.inventoryReorder', value: r.reorder.length, warn: r.reorder.length > 0, page: access.can('inventory', 'reports') ? 'inventory-reports' : 'inventory-stock' },
  ];
}
