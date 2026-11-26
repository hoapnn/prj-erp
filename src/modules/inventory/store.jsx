// Inventory store: one zustand store per organization, persisted as vvs-inventory-v1:<tenant>.
// Stock is never typed in: it is the sum of posted documents (receipts, issues, transfers, count adjustments).
// Count adjustments that move a lot of stock wait for a manager on the platform approvals. A delivered Sales
// order takes its stock out automatically, so Sales and Inventory always agree.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { publish, useEvent } from '../../platform/events';
import { demoNow } from '../../platform/clock';
import { TODAY_ISO } from '../../platform/format';
import { useAccess, useAudit, useMasterData, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { seedInventory } from './data/seed';

/** A stock count that moves this many units or more on any line needs a manager's approval */
export const COUNT_APPROVAL_UNITS = 5;

const EMPTY = { warehouses: [], items: [], moves: [], issued: [], received: [] };
const stores = {};
/** The store of one organization (created on first use) */
export function inventoryStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...seedInventory(tenantId),
        upsertItem: (it) => set((s) => ({ items: s.items.some((x) => x.id === it.id) ? s.items.map((x) => (x.id === it.id ? it : x)) : [...s.items, it] })),
        removeItem: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
        upsertWarehouse: (w) => set((s) => ({ warehouses: s.warehouses.some((x) => x.id === w.id) ? s.warehouses.map((x) => (x.id === w.id ? w : x)) : [...s.warehouses, w] })),
        patchItem: (id, p) => set((s) => ({ items: s.items.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        addMove: (m) => set((s) => ({ moves: [m, ...s.moves] })),
        patchMove: (id, p) => set((s) => ({ moves: s.moves.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        markIssued: (orderId) => set((s) => ({ issued: [...s.issued, orderId] })),
        markReceived: (receiptId) => set((s) => ({ received: [...(s.received || []), receiptId] })),
        reset: () => set(seedInventory(tenantId)),
      }),
      { name: `vvs-inventory-v1:${tenantId}`, partialize: (s) => ({ items: s.items, warehouses: s.warehouses, moves: s.moves, issued: s.issued, received: s.received }) },
    ),
  );
  stores[tenantId].setState({}); // write the sample data out now, so it survives a reload before any change
  return stores[tenantId];
}

/** Stock on hand per "item|warehouse", summed from posted documents only */
export function stockMap(moves) {
  const m = {};
  const add = (k, q) => (m[k] = (m[k] || 0) + q);
  for (const mv of moves) {
    if (mv.status !== 'posted') continue;
    for (const l of mv.lines) {
      if (mv.type === 'receipt') add(`${l.item}|${mv.warehouse}`, l.qty);
      else if (mv.type === 'issue') add(`${l.item}|${mv.warehouse}`, -l.qty);
      else if (mv.type === 'transfer') {
        add(`${l.item}|${mv.from}`, -l.qty);
        add(`${l.item}|${mv.to}`, l.qty);
      } else if (mv.type === 'adjust') add(`${l.item}|${mv.warehouse}`, l.qty);
    }
  }
  return m;
}
/** Quantity of one item in one warehouse (or across all of them when no warehouse is given) */
export function qtyOf(map, item, wh) {
  if (wh) return map[`${item}|${wh}`] || 0;
  return Object.keys(map).filter((k) => k.startsWith(`${item}|`)).reduce((s, k) => s + map[k], 0);
}
export const isLow = (item, total) => item.reorder > 0 && total <= item.reorder;

/** Next item code, IT-0001, IT-0002 … */
export function nextItemCode(items) {
  const n = Math.max(0, ...items.map((i) => Number(String(i.code).replace(/\D/g, '')) || 0));
  return `IT-${String(n + 1).padStart(4, '0')}`;
}

/** Books a receipt, issue or transfer. Issues and transfers need the stock unless allowShort (Sales deliveries). */
export function bookMove(useS, md, type, f) {
  const s = useS.getState();
  const map = stockMap(s.moves);
  const lines = f.lines.filter((l) => Number(l.qty) > 0).map((l) => ({ item: l.item, qty: Number(l.qty), cost: Number(l.cost) || 0 }));
  if (!lines.length) return { error: 'noLines' };
  if (type !== 'receipt' && !f.allowShort) {
    const src = type === 'transfer' ? f.from : f.warehouse;
    const short = lines.find((l) => qtyOf(map, l.item, src) < l.qty);
    if (short) return { error: 'short', item: short.item };
  }
  if (type === 'receipt') {
    // moving average cost: what was on the shelf and what came in, weighted by quantity
    for (const l of lines) {
      const it = s.items.find((x) => x.id === l.item);
      const have = Math.max(0, qtyOf(map, l.item));
      const cost = have > 0 && it ? Math.round((have * it.cost + l.qty * l.cost) / (have + l.qty)) : l.cost;
      useS.getState().patchItem(l.item, { cost });
    }
  }
  const move = { id: `m${Date.now().toString(36)}`, number: md.takeCode(`stock-${type}`), type, date: f.date || TODAY_ISO, status: 'posted', warehouse: f.warehouse || null, from: f.from || null, to: f.to || null, lines, partner: f.partner || '', ref: f.ref || '', note: f.note || '', by: f.by };
  useS.getState().addMove(move);
  // report items that just fell to their reorder level
  const after = stockMap([move, ...s.moves]);
  const low = lines.map((l) => s.items.find((x) => x.id === l.item)).filter((it) => it && isLow(it, qtyOf(after, it.id)) && !isLow(it, qtyOf(map, it.id)));
  return { move, low };
}

/** Books a stock count: differences become adjustments, big ones wait for approval */
export function bookCount(useS, md, warehouse, counted, f) {
  const s = useS.getState();
  const map = stockMap(s.moves);
  const lines = s.items
    .filter((i) => i.active && counted[i.id] !== '' && counted[i.id] != null)
    .map((i) => {
      const system = qtyOf(map, i.id, warehouse);
      const diff = Number(counted[i.id]) - system;
      return diff ? { item: i.id, qty: diff, cost: i.cost } : null;
    })
    .filter(Boolean);
  if (!lines.length) return { none: true };
  const pending = lines.some((l) => Math.abs(l.qty) >= COUNT_APPROVAL_UNITS);
  const move = { id: `m${Date.now().toString(36)}`, number: md.takeCode('stock-count'), type: 'adjust', date: TODAY_ISO, status: pending ? 'pending' : 'posted', warehouse, lines, partner: '', ref: 'Stock count', note: f.note || '', by: f.by };
  s.addMove(move);
  return { move, pending };
}

/** Background service (runs while Inventory is switched on for the organization, whoever is signed in) */
export function InventoryService() {
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = inventoryStore(tenantId);
  const md = useMasterData();
  const notes = useNotifications('inventory');
  const approvals = state.erp.approvals;
  const moves = useS((s) => s.moves);
  const warehouses = useS((s) => s.warehouses);
  const [catalogAsk, setCatalogAsk] = useState(0);
  // a count waiting for approval gets its request on the approvals inbox (once)
  useEffect(() => {
    for (const m of moves.filter((x) => x.status === 'pending')) {
      const id = `ap-inv-${m.id}`;
      if (approvals.some((a) => a.id === id)) continue;
      const wh = warehouses.find((w) => w.id === m.warehouse);
      dispatch({ type: 'approval/add', approval: { id, status: 'pending', at: demoNow(), requester: m.by, module: 'inventory', resource: 'stock', kind: 'stock.count', title: `${m.number}: stock count at ${wh?.name || m.warehouse}`, detail: `${m.lines.length} item${m.lines.length === 1 ? '' : 's'} differ from the books`, ref: { page: 'inventory-counts', params: { count: m.id } }, payload: { moveId: m.id } } });
    }
  }, [moves, approvals, warehouses]); // eslint-disable-line react-hooks/exhaustive-deps
  // a delivered Sales order takes its stock out of the default warehouse
  useEvent('sales.order.delivered', (e) => {
    const { order } = e.payload;
    const s = useS.getState();
    if (e.payload.tenantId !== tenantId || s.issued.includes(order.id)) return;
    s.markIssued(order.id);
    const wh = s.warehouses.find((w) => w.isDefault && w.active) || s.warehouses[0];
    const lines = order.lines.map((l) => ({ item: s.items.find((i) => i.product && i.product === l.product)?.id, qty: l.delivered || l.qty })).filter((l) => l.item);
    if (!wh || !lines.length) return;
    const r = bookMove(useS, md, 'issue', { warehouse: wh.id, lines, partner: order.company, ref: order.number, note: 'Sales delivery', by: order.owner, allowShort: true });
    for (const it of r.low || []) {
      notes.add({ kind: 'stock', title: `${it.name} is at its reorder level`, page: 'inventory-items', params: { item: it.id } });
      publish('inventory.stock.low', { tenantId, item: it.id });
    }
  });
  // Purchasing received goods on a purchase order: book the receipt (once per Purchasing receipt)
  useEvent('procurement.receipt.posted', (e) => {
    const { receipt } = e.payload;
    const s = useS.getState();
    if (e.payload.tenantId !== tenantId || (s.received || []).includes(receipt.id)) return;
    s.markReceived(receipt.id);
    const wh = s.warehouses.find((w) => w.id === receipt.warehouse && w.active) || s.warehouses.find((w) => w.isDefault && w.active) || s.warehouses[0];
    const lines = receipt.lines.filter((l) => s.items.some((i) => i.id === l.item));
    if (!wh || !lines.length) return;
    const r = bookMove(useS, md, 'receipt', { warehouse: wh.id, lines, partner: receipt.vendorName, ref: receipt.poNumber, note: 'Purchase order receipt', by: receipt.by, date: receipt.date });
    if (r.move) publish('inventory.receipt.posted', { tenantId, receiptId: receipt.id, moveId: r.move.id, number: r.move.number, warehouse: wh.id });
  });
  // what can be stocked, for modules that buy or sell items (Purchasing): sent on start, on request and on change
  const items = useS((s) => s.items);
  useEffect(() => {
    const map = stockMap(moves);
    publish('inventory.catalog.snapshot', {
      tenantId,
      items: items.map((i) => ({ id: i.id, code: i.code, name: i.name, unit: i.unit, cost: i.cost, reorder: i.reorder, active: i.active, onHand: qtyOf(map, i.id) })),
      warehouses: warehouses.map((w) => ({ id: w.id, code: w.code, name: w.name, isDefault: !!w.isDefault, active: w.active })),
    });
  }, [items, warehouses, moves, catalogAsk]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvent('inventory.catalog.request', (e) => e.payload.tenantId === tenantId && setCatalogAsk((n) => n + 1));
  useEvent('platform.approval.decided', (e) => {
    const ap = e.payload.approval;
    if (e.payload.tenantId !== tenantId || ap.module !== 'inventory' || !ap.payload?.moveId) return;
    useS.getState().patchMove(ap.payload.moveId, { status: ap.status === 'approved' ? 'posted' : 'rejected', decidedBy: ap.decidedBy || null });
  });
  useEvent('platform.reset', () => useS.getState().reset());
  return null;
}

const Ctx = createContext(null);
export function InventoryProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={inventoryStore(state.tenant.id)}>{children}</Ctx.Provider>;
}
export const useInv = (selector = (s) => s) => {
  const useS = useContext(Ctx);
  return useS ? useS(selector) : selector(EMPTY);
};
/** Stock on hand per "item|warehouse" for the current organization */
export function useStock() {
  const moves = useInv((s) => s.moves);
  return useMemo(() => stockMap(moves), [moves]);
}

export function useInvActions() {
  const useCtx = useContext(Ctx);
  const { state } = usePlatform();
  const useS = useCtx || inventoryStore(state.tenant.id);
  const md = useMasterData();
  const access = useAccess();
  const audit = useAudit();
  const { toast } = useUi();
  const by = access.me.id;
  return useMemo(() => {
    const name = (id) => useS.getState().items.find((i) => i.id === id)?.name || id;
    return {
      saveItem(f) {
        const s = useS.getState();
        const id = f.id || `${state.tenant.id}-i${Date.now().toString(36)}`;
        const item = { ...f, id, code: f.code || nextItemCode(s.items), cost: Number(f.cost) || 0, reorder: Number(f.reorder) || 0, product: f.product || null, active: f.active !== false };
        s.upsertItem(item);
        audit(f.id ? 'item.updated' : 'item.created', `${item.code} · ${item.name}`, 'inventory');
        toast(`${item.name} saved`);
        return item;
      },
      removeItem(id) {
        const s = useS.getState();
        if (s.moves.some((m) => m.lines.some((l) => l.item === id))) return false;
        const nm = name(id);
        s.removeItem(id);
        audit('item.deleted', nm, 'inventory');
        toast(`${nm} deleted`);
        return true;
      },
      saveWarehouse(f) {
        const s = useS.getState();
        const w = { ...f, id: f.id || `${state.tenant.id}-w${Date.now().toString(36)}`, active: f.active !== false, isDefault: !!f.isDefault };
        if (w.isDefault) for (const x of s.warehouses) if (x.id !== w.id && x.isDefault) s.upsertWarehouse({ ...x, isDefault: false });
        s.upsertWarehouse(w);
        audit(f.id ? 'warehouse.updated' : 'warehouse.created', `${w.code} · ${w.name}`, 'inventory');
        toast(`${w.name} saved`);
        return w;
      },
      post(type, f) {
        const r = bookMove(useS, md, type, { ...f, by });
        if (r.error) return r;
        const wh = useS.getState().warehouses.find((w) => w.id === (f.warehouse || f.from));
        audit(`${type}.posted`, `${r.move.number} · ${wh?.name || ''}`, 'inventory');
        for (const it of r.low || []) toast(`${it.name} is at its reorder level`);
        toast(`${r.move.number} posted`);
        return r;
      },
      count(warehouse, counted, note) {
        const r = bookCount(useS, md, warehouse, counted, { note, by });
        if (r.none) return r;
        audit('count.submitted', `${r.move.number} · ${r.pending ? 'waiting for approval' : 'posted'}`, 'inventory');
        toast(r.pending ? `${r.move.number} sent for approval` : `${r.move.number} posted`);
        return r;
      },
    };
  }, [useS, md, audit, by, toast, state.tenant.id]);
}
