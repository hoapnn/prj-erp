// Sales module store: one zustand store per organization, persisted as vvs-sales-v1:<tenant>.
// Platform data (partners, products, numbering, people, roles) is read through the platform hooks.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiClient, apiEnabled } from '../../platform/api';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO, addDays } from '../../platform/format';
import { useAccess, useAudit, useMasterData, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { lineTotals } from '../../ui/LinesEditor';
import { seedOrders } from './data/seed';
import { httpSalesActions, syncSales } from './http';

const stores = {};
/** The store of one organization (created on first use) */
export function salesStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        // on the server (adapter http): starts empty, SalesService reads the orders; the browser copy is a cache
        orders: apiEnabled(tenantId) ? [] : seedOrders(tenantId),
        handoffs: {}, // deal id → { deal, quote } handed over by the CRM when a deal is won / a quote accepted
        upsert: (order) => set((s) => ({ orders: s.orders.some((o) => o.id === order.id) ? s.orders.map((o) => (o.id === order.id ? order : o)) : [order, ...s.orders] })),
        patch: (id, p) => set((s) => ({ orders: s.orders.map((o) => (o.id === id ? { ...o, ...p } : o)) })),
        remove: (id) => set((s) => ({ orders: s.orders.filter((o) => o.id !== id) })),
        handoff: (dealId, data) => set((s) => ({ handoffs: { ...s.handoffs, [dealId]: { ...(s.handoffs[dealId] || {}), ...data } } })),
        reset: () => set({ orders: apiEnabled(tenantId) ? [] : seedOrders(tenantId), handoffs: {} }),
      }),
      { name: `vvs-sales-v1:${tenantId}`, partialize: (s) => ({ orders: s.orders, handoffs: s.handoffs }) },
    ),
  );
  return stores[tenantId];
}

const Ctx = createContext(null);

/** The API client of the organization when its Sales live on the server, acting as the person signed in (or previewed) */
function useApi() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const who = state.session.viewAs || state.session.userId;
  return apiEnabled(tenantId) ? apiClient(tenantId, () => who) : null;
}

/** Background service (runs while Sales is switched on for the organization): takes hand-overs from the CRM */
export function SalesService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = salesStore(tenantId);
  const notes = useNotifications('sales');
  const api = useApi();
  const canRead = useAccess().can('sales', 'orders'); // a person without Sales would only get a 403
  // adapter http: read the orders from the server on start and after a demo reset
  useEffect(() => {
    if (api && canRead) syncSales(useS, api).catch((e) => console.warn('sales sync', e.message));
  }, [tenantId, canRead]); // eslint-disable-line react-hooks/exhaustive-deps
  // a won deal or an accepted quote is a hand-over from the CRM: keep it, and tell Sales there's an order to make
  useEvent('crm.quote.accepted', (e) => e.payload.tenantId === tenantId && useS.getState().handoff(e.payload.quote.deal, { quote: e.payload.quote }));
  useEvent('crm.deal.won', (e) => {
    const { deal } = e.payload;
    if (e.payload.tenantId !== tenantId || useS.getState().orders.some((o) => o.deal === deal.id)) return;
    useS.getState().handoff(deal.id, { deal });
    notes.add({ kind: 'won', title: `${deal.company} won — create the sales order`, page: 'sales-orders', params: { fromDeal: deal.id } });
  });
  useEvent('platform.reset', () => {
    useS.getState().reset();
    if (api && canRead) syncSales(useS, api).catch((e) => console.warn('sales sync', e.message));
  });
  // what other modules link to (Projects): the order list, sent on start, on request and on change
  const orders = useS((s) => s.orders);
  const [ask, setAsk] = useState(0);
  useEffect(() => {
    publish('sales.orders.snapshot', { tenantId, orders: orders.map(orderFact) });
  }, [orders, ask]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvent('sales.orders.request', (e) => e.payload.tenantId === tenantId && setAsk((n) => n + 1));
  return null;
}
/** What other modules keep of a sales order */
export function orderFact(o) {
  const x = lineTotals(o.lines);
  return { id: o.id, number: o.number, company: o.company, partner: o.partner || null, deal: o.deal || null, status: o.status, currency: o.currency, net: x.net, total: x.total, orderDate: o.orderDate, deliveryDate: o.deliveryDate || null, owner: o.owner, lines: (o.lines || []).map((l) => ({ name: l.name, qty: l.qty })) };
}

/** Mounted by the shell while the person can use Sales: the tenant's store for the pages */
export function SalesProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={salesStore(state.tenant.id)}>{children}</Ctx.Provider>;
}

/** Select from the current organization's Sales store */
const EMPTY = { orders: [], handoffs: {} };
export const useSales = (selector = (s) => s) => {
  const useS = useContext(Ctx);
  // outside the provider (Sales not licensed / no role): nothing. The provider is there or not for a component's whole life.
  return useS ? useS(selector) : selector(EMPTY); // eslint-disable-line react-hooks/rules-of-hooks
};
export const useSalesAvailable = () => !!useContext(Ctx);

export const ORDER_STATUS = {
  draft: ['sales.status.draft', 'grey'],
  confirmed: ['sales.status.confirmed', 'blue'],
  delivering: ['sales.status.delivering', 'violet'],
  delivered: ['sales.status.delivered', 'green'],
  cancelled: ['sales.status.cancelled', 'red'],
};
export const remaining = (l) => Math.max(0, (Number(l.qty) || 0) - (Number(l.delivered) || 0));
export const orderTotals = (o) => lineTotals(o.lines);

/** Orders inside the person's data scope (own / team / department / all of Sales) */
export function useOrders() {
  const orders = useSales((s) => s.orders);
  const access = useAccess();
  const { owners } = access.scopeFor('sales');
  return useMemo(() => (owners ? orders.filter((o) => owners.has(o.owner)) : orders), [orders, owners]);
}

/** Everything that changes orders goes through here: numbering, audit log, events, notifications */
export function useSalesActions() {
  const useS = useContext(Ctx);
  const md = useMasterData();
  const audit = useAudit();
  const access = useAccess();
  const { toast } = useUi();
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const api = useApi();
  return useMemo(() => {
    if (api) return httpSalesActions({ useS, api, md, audit, toast, publish, tenantId, me: access.me.id, today: TODAY_ISO, addDays, remaining });
    const get = (id) => useS.getState().orders.find((o) => o.id === id);
    const ensurePartner = (company) => md.partnerByName(company) || md.addPartner({ name: company, owner: access.me.id, source: 'sales' }, 'sales');
    return {
      create(fields) {
        const partner = ensurePartner(fields.company);
        const order = { id: `so${Date.now().toString(36)}`, number: md.takeCode('order'), status: 'draft', owner: access.me.id, orderDate: TODAY_ISO, deliveryDate: addDays(TODAY_ISO, 7), deliveries: [], partner: partner.id, ...fields, lines: fields.lines.map((l) => ({ ...l, qty: Number(l.qty), price: Number(l.price), discount: Number(l.discount) || 0, delivered: 0 })) };
        useS.getState().upsert(order);
        audit('order.created', `${order.number} · ${order.company}`, 'sales');
        publish('sales.order.created', { tenantId, order });
        return order;
      },
      update(id, fields) {
        useS.getState().patch(id, { ...fields, ...(fields.lines ? { lines: fields.lines.map((l) => ({ delivered: 0, ...l, qty: Number(l.qty), price: Number(l.price), discount: Number(l.discount) || 0 })) } : {}) });
      },
      confirm(id) {
        const o = get(id);
        useS.getState().patch(id, { status: 'confirmed', confirmedAt: TODAY_ISO });
        audit('order.confirmed', `${o.number} · ${o.company}`, 'sales');
        publish('sales.order.confirmed', { tenantId, order: { ...o, status: 'confirmed' } });
        toast(`${o.number} confirmed`);
      },
      cancel(id) {
        const o = get(id);
        useS.getState().patch(id, { status: 'cancelled' });
        audit('order.cancelled', `${o.number} · ${o.company}`, 'sales');
        toast(`${o.number} cancelled`);
      },
      remove(id) {
        const o = get(id);
        useS.getState().remove(id);
        audit('order.deleted', `${o.number} · ${o.company}`, 'sales');
      },
      /** Ship what's left (or the given qty per line) on a new delivery note */
      ship(id, qtys) {
        const o = get(id);
        const lines = o.lines.map((l) => ({ line: l.id, qty: Math.min(remaining(l), qtys?.[l.id] ?? remaining(l)) })).filter((x) => x.qty > 0);
        if (!lines.length) return null;
        const dv = { id: `dv${Date.now().toString(36)}`, number: md.takeCode('delivery'), date: TODAY_ISO, status: 'shipped', lines };
        const next = o.lines.map((l) => ({ ...l, delivered: (l.delivered || 0) + (lines.find((x) => x.line === l.id)?.qty || 0) }));
        useS.getState().patch(id, { lines: next, deliveries: [...o.deliveries, dv], status: 'delivering' });
        audit('delivery.shipped', `${dv.number} · ${o.number}`, 'sales');
        toast(`${dv.number} shipped for ${o.number}`);
        return dv;
      },
      delivered(id, dvId) {
        const o = get(id);
        const deliveries = o.deliveries.map((d) => (d.id === dvId ? { ...d, status: 'delivered', deliveredAt: TODAY_ISO } : d));
        const done = o.lines.every((l) => remaining(l) === 0) && deliveries.every((d) => d.status === 'delivered');
        useS.getState().patch(id, { deliveries, status: done ? 'delivered' : 'delivering' });
        const dv = deliveries.find((d) => d.id === dvId);
        audit('delivery.delivered', `${dv.number} · ${o.number}`, 'sales');
        if (done) publish('sales.order.delivered', { tenantId, order: { ...o, deliveries, status: 'delivered' } });
        toast(done ? `${o.number} fully delivered` : `${dv.number} delivered`);
      },
    };
  }, [useS, md, audit, access.me.id, toast, tenantId, api]);
}

export { orderTotals as totalsOf };
