// Purchasing store: one zustand store per organization, persisted as vvs-procurement-v1:<tenant>.
// Requests are approved, turned into purchase orders, purchase orders at or above the approval limit wait for a
// manager, goods received on a purchase order become an Inventory receipt (event), and vendor bills recorded
// against what was received go to Finance as payables (event). Nothing here imports another module.
import { createContext, useContext, useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { demoNow } from '../../platform/clock';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO, addDays, dayDiff } from '../../platform/format';
import { useAccess, useAudit, useMasterData, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { lineNet, lineTotals } from '../../ui/LinesEditor';
import { seedProcurement } from './data/seed';

const EMPTY = { orders: [], bills: [], requests: [], vendors: {}, settings: { approvalLimit: 0, defaultTerms: 30 }, catalog: { items: [], warehouses: [], at: 0 }, handled: [] };
const stores = {};
const upsert = (list, x) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [x, ...list]);

/** The store of one organization (created on first use) */
export function procurementStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...seedProcurement(tenantId),
        upsertOrder: (o) => set((s) => ({ orders: upsert(s.orders, o) })),
        patchOrder: (id, p) => set((s) => ({ orders: s.orders.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        removeOrder: (id) => set((s) => ({ orders: s.orders.filter((x) => x.id !== id) })),
        upsertRequest: (r) => set((s) => ({ requests: upsert(s.requests, r) })),
        patchRequest: (id, p) => set((s) => ({ requests: s.requests.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        addBill: (b) => set((s) => ({ bills: [b, ...s.bills] })),
        patchBill: (id, p) => set((s) => ({ bills: s.bills.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        setVendor: (id, info) => set((s) => ({ vendors: { ...s.vendors, [id]: { ...(s.vendors[id] || {}), ...info } } })),
        setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        setCatalog: (c) => set({ catalog: c }),
        markHandled: (id) => set((s) => ({ handled: [...s.handled, id].slice(-200) })),
        reset: () => set(seedProcurement(tenantId)),
      }),
      { name: `vvs-procurement-v1:${tenantId}`, partialize: (s) => ({ orders: s.orders, bills: s.bills, requests: s.requests, vendors: s.vendors, settings: s.settings, catalog: s.catalog, handled: s.handled }) },
    ),
  );
  stores[tenantId].setState({}); // write the sample data out now, so it survives a reload before any change
  return stores[tenantId];
}

// status → [label key, pill tone]
export const PO_STATUS = {
  draft: ['procurement.status.draft', 'grey'],
  pending: ['procurement.status.pending', 'amber'],
  approved: ['procurement.status.approved', 'blue'],
  rejected: ['procurement.status.rejected', 'red'],
  sent: ['procurement.status.sent', 'violet'],
  partial: ['procurement.status.partial', 'amber'],
  received: ['procurement.status.received', 'green'],
  billed: ['procurement.status.billed', 'green'],
  cancelled: ['procurement.status.cancelled', 'grey'],
};
export const PR_STATUS = {
  draft: ['procurement.status.draft', 'grey'],
  pending: ['procurement.status.pending', 'amber'],
  approved: ['procurement.status.approved', 'blue'],
  rejected: ['procurement.status.rejected', 'red'],
  ordered: ['procurement.status.ordered', 'green'],
};
export const BILL_STATUS = { open: ['procurement.status.unpaid', 'blue'], overdue: ['procurement.status.overdue', 'red'], paid: ['procurement.status.paid', 'green'] };

const round = (n, cur) => (cur === 'VND' ? Math.round(n) : Math.round(n * 100) / 100);
export const poTotals = (o) => lineTotals(o.lines);
/** Amount in another currency → the organization's currency, at the rate in business settings */
export function toBaseWith(business) {
  const { currency: base, fx = {} } = business;
  return (amount, cur) => (cur === base ? amount : base === 'VND' ? amount * (fx[cur] || 1) : cur === 'VND' ? amount / (fx[base] || 1) : amount);
}
export const openQty = (l) => Math.max(0, l.qty - (l.received || 0));
export const unbilledQty = (l) => Math.max(0, (l.received || 0) - (l.billed || 0));
/** The status a person sees: a received order whose every line is billed reads as "Billed" */
export function poState(o) {
  if (o.status === 'received' && o.lines.every((l) => (l.billed || 0) >= l.qty)) return 'billed';
  return o.status;
}
export const isLate = (o) => ['approved', 'sent', 'partial'].includes(o.status) && o.expectedDate && dayDiff(o.expectedDate) < 0;
export function billState(b) {
  const total = round(lineTotals(b.lines).total, b.currency);
  const balance = round(Math.max(0, total - (b.paid || 0)), b.currency);
  return { ...b, total, balance, state: balance <= 0 ? 'paid' : dayDiff(b.dueDate) < 0 ? 'overdue' : 'open', late: balance > 0 ? Math.max(0, -dayDiff(b.dueDate)) : 0 };
}
/** What Finance keeps of a vendor bill (its payables ledger) */
export function billFact(b) {
  const x = lineTotals(b.lines);
  return { id: b.id, number: b.number, vendorInvoice: b.vendorInvoice, po: b.po, poNumber: b.poNumber, vendor: b.vendor, vendorName: b.vendorName, currency: b.currency, date: b.date, dueDate: b.dueDate, net: round(x.net, b.currency), vat: round(x.vat, b.currency), total: round(x.total, b.currency), by: b.by, lines: (b.lines || []).map((l) => ({ line: l.line, name: l.name, unit: l.unit, qty: l.qty, price: l.price, discount: l.discount || 0, vat: l.vat })) };
}

/** Background service (runs while Purchasing is switched on for the organization, whoever is signed in) */
export function ProcurementService() {
  const { state, dispatch } = usePlatform();
  const md = useMasterData();
  const tenantId = state.tenant.id;
  const useS = procurementStore(tenantId);
  const notes = useNotifications('procurement');
  const approvals = state.erp.approvals;
  const orders = useS((s) => s.orders);
  const requests = useS((s) => s.requests);
  const mine = (e) => e.payload?.tenantId === tenantId;
  // documents waiting for a decision get their request on the approvals inbox (once)
  useEffect(() => {
    for (const o of orders.filter((x) => x.status === 'pending')) {
      const id = `ap-proc-${o.id}`;
      if (approvals.some((a) => a.id === id)) continue;
      const x = poTotals(o);
      dispatch({ type: 'approval/add', approval: { id, status: 'pending', at: demoNow(), requester: o.buyer, module: 'procurement', resource: 'orders', kind: 'procurement.po', title: `${o.number}: purchase from ${o.vendorName}`, detail: `${o.currency} ${round(x.total, o.currency).toLocaleString('en-US')} · over the approval limit`, ref: { page: 'procurement-orders', params: { order: o.id } }, payload: { poId: o.id } } });
    }
    for (const r of requests.filter((x) => x.status === 'pending')) {
      const id = `ap-proc-${r.id}`;
      if (approvals.some((a) => a.id === id)) continue;
      dispatch({ type: 'approval/add', approval: { id, status: 'pending', at: demoNow(), requester: r.requester, module: 'procurement', resource: 'requests', kind: 'procurement.request', title: `${r.number}: ${r.title}`, detail: `${r.lines.length} line${r.lines.length === 1 ? '' : 's'} · needed by ${r.neededBy}`, ref: { page: 'procurement-requests', params: { request: r.id } }, payload: { requestId: r.id } } });
    }
  }, [orders, requests, approvals]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvent('platform.approval.decided', (e) => {
    const ap = e.payload.approval;
    if (!mine(e) || ap.module !== 'procurement') return;
    const s = useS.getState();
    const ok = ap.status === 'approved';
    if (ap.payload?.poId) {
      const o = s.orders.find((x) => x.id === ap.payload.poId);
      if (!o || o.status !== 'pending') return;
      s.patchOrder(o.id, { status: ok ? 'approved' : 'rejected', approvedBy: ap.decidedBy || null, decisionNote: ap.note || '' });
      notes.add({ kind: 'po', title: `${o.number} ${ok ? 'approved — ready to send' : 'rejected'}`, page: 'procurement-orders', params: { order: o.id }, to: o.buyer });
    }
    if (ap.payload?.requestId) {
      const r = s.requests.find((x) => x.id === ap.payload.requestId);
      if (!r || r.status !== 'pending') return;
      s.patchRequest(r.id, { status: ok ? 'approved' : 'rejected', decidedBy: ap.decidedBy || null, decisionNote: ap.note || '' });
      notes.add({ kind: 'request', title: `${r.number} ${ok ? 'approved' : 'rejected'}: ${r.title}`, page: 'procurement-requests', params: { request: r.id }, to: r.requester });
    }
  });
  // Inventory tells us what can be stocked (items, warehouses, what is on hand)
  useEvent('inventory.catalog.snapshot', (e) => mine(e) && useS.getState().setCatalog({ items: e.payload.items || [], warehouses: e.payload.warehouses || [], at: Date.now() }));
  // Inventory booked our goods receipt: keep its document number on the receipt
  useEvent('inventory.receipt.posted', (e) => {
    if (!mine(e) || !e.payload.receiptId) return;
    const s = useS.getState();
    const o = s.orders.find((x) => x.receipts.some((r) => r.id === e.payload.receiptId));
    if (o) s.patchOrder(o.id, { receipts: o.receipts.map((r) => (r.id === e.payload.receiptId ? { ...r, number: e.payload.number, moveId: e.payload.moveId } : r)) });
  });
  // an item fell to its reorder level: tell the people who buy
  useEvent('inventory.stock.low', (e) => {
    if (!mine(e)) return;
    const it = useS.getState().catalog.items.find((i) => i.id === e.payload.item);
    notes.add({ kind: 'reorder', title: `${it?.name || 'An item'} needs reordering`, page: 'procurement-requests', params: { restock: e.payload.item } });
  });
  // MRP in Production proposes a purchase: a draft request for the buyers (once per item and date), with the catalogue item when the codes match
  useEvent('production.pr.proposed', (e) => {
    if (!mine(e)) return;
    const x = e.payload;
    const s = useS.getState();
    const key = `mrp-${x.sku}-${x.needBy}`;
    if (s.handled.includes(key)) return;
    const it = s.catalog.items.find((i) => i.code === x.sku);
    const requester = state.erp.users.find((u) => u.status === 'active' && u.access?.procurement)?.id;
    if (!requester) return;
    const r = { id: `pr${Date.now().toString(36)}${s.requests.length}`, number: md.takeCode('po-request'), title: `MRP: ${x.name || x.sku}`, requester, neededBy: x.needBy, status: 'draft', lines: [{ id: 'l1', item: it?.id || null, name: x.name || x.sku, unit: it?.unit || 'pcs', qty: x.qty, price: it?.cost || 0 }], createdAt: TODAY_ISO, note: 'Proposed by MRP in Production' };
    s.upsertRequest(r);
    useS.setState({ handled: [...s.handled, key].slice(-300) });
    notes.add({ kind: 'reorder', title: `${r.number}: MRP proposes buying ${x.qty} × ${x.name || x.sku} by ${x.needBy}`, page: 'procurement-requests', params: { request: r.id } });
  });
  // Controlling's answer to a submitted purchase order: keep it on the order and warn when it is tight or over
  useEvent('controlling.budget.checked', (e) => {
    if (!mine(e)) return;
    const x = e.payload;
    const o = useS.getState().orders.find((y) => y.number === x.po);
    if (!o) return;
    useS.getState().patchOrder(o.id, { budget: { status: x.status, use: x.use } });
    if (x.status !== 'ok') notes.add({ kind: 'alert', title: `${x.po}: ${x.status === 'block' ? 'over' : 'close to'} the budget of ${x.centre} (${x.use}% used)`, page: 'procurement-orders', params: { order: o.id } });
  });
  // Finance pays bills: keep what's been paid in step
  useEvent('finance.bills.snapshot', (e) => {
    if (!mine(e)) return;
    const s = useS.getState();
    for (const [id, paid] of Object.entries(e.payload.paid || {})) {
      const b = s.bills.find((x) => x.id === id);
      if (b && b.paid !== paid) s.patchBill(id, { paid });
    }
  });
  const snapshot = () => publish('procurement.bills.snapshot', { tenantId, bills: useS.getState().bills.map(billFact) });
  useEvent('procurement.bills.request', (e) => mine(e) && snapshot());
  useEvent('platform.reset', () => {
    useS.getState().reset();
    snapshot();
  });
  useEffect(() => {
    publish('inventory.catalog.request', { tenantId });
    snapshot();
  }, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const Ctx = createContext(null);
/** Mounted by the shell while the person can use Purchasing */
export function ProcurementProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={procurementStore(state.tenant.id)}>{children}</Ctx.Provider>;
}
export const useProc = (selector = (s) => s) => {
  const useS = useContext(Ctx);
  return useS ? useS(selector) : selector(EMPTY); // eslint-disable-line react-hooks/rules-of-hooks -- the provider is there or not for the whole life of a component
};

/** Requests the person may see: requesters (scope own) see their own */
export function useRequests() {
  const access = useAccess();
  const requests = useProc((s) => s.requests);
  const { owners } = access.scopeFor('procurement');
  return useMemo(() => (owners ? requests.filter((r) => owners.has(r.requester)) : requests), [requests, owners]);
}
export function useBills() {
  const bills = useProc((s) => s.bills);
  return useMemo(() => bills.map(billState), [bills]);
}
export function useToBase() {
  const md = useMasterData();
  return useMemo(() => toBaseWith(md.business), [md.business]);
}
/** Supplier partners from the shared directory, with Purchasing's terms for each */
export function useVendors() {
  const md = useMasterData();
  const info = useProc((s) => s.vendors);
  return useMemo(() => md.partners.filter((p) => p.roles?.includes('supplier')).map((p) => ({ ...p, info: { terms: 30, leadDays: 7, contact: '', email: '', phone: '', category: '', ...(info[p.id] || {}) } })).sort((a, b) => a.name.localeCompare(b.name)), [md.partners, info]);
}

/** Everything that changes purchasing documents: numbering, approvals, audit log, events */
export function useProcActions() {
  const useCtx = useContext(Ctx);
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = useCtx || procurementStore(tenantId);
  const md = useMasterData();
  const access = useAccess();
  const audit = useAudit();
  const { toast } = useUi();
  const by = access.me.id;
  return useMemo(() => {
    const S = () => useS.getState();
    const po = (id) => S().orders.find((x) => x.id === id);
    const toBase = toBaseWith(md.business);
    const cleanLines = (lines) => lines.map((l) => ({ id: l.id, item: l.item || null, product: null, name: String(l.name).trim(), unit: l.unit || 'unit', qty: Number(l.qty), price: Number(l.price), discount: Number(l.discount) || 0, vat: l.vat ?? '10', received: Number(l.received) || 0, billed: Number(l.billed) || 0 }));
    const needsApproval = (o) => toBase(poTotals(o).total, o.currency) >= S().settings.approvalLimit;
    const actions = {
      needsApproval,
      /** Create (draft) or update a draft purchase order */
      savePo(f, id) {
        const vendor = md.partnerById(f.vendor);
        const fields = { vendor: f.vendor, vendorName: vendor?.name || f.vendorName || '', currency: f.currency, orderDate: f.orderDate, expectedDate: f.expectedDate, warehouse: f.warehouse || '', notes: (f.notes || '').trim(), lines: cleanLines(f.lines), request: f.request || null };
        if (id) {
          S().patchOrder(id, fields);
          audit('po.updated', `${po(id).number} · ${fields.vendorName}`, 'procurement');
          return po(id);
        }
        const o = { id: `po${Date.now().toString(36)}`, number: md.takeCode('po'), status: 'draft', buyer: by, approvedBy: null, receipts: [], ...fields };
        S().upsertOrder(o);
        if (o.request) S().patchRequest(o.request, { status: 'ordered', po: o.id });
        audit('po.created', `${o.number} · ${o.vendorName}`, 'procurement');
        return o;
      },
      /** Submit a draft: over the limit it waits for a manager, otherwise it is approved at once */
      submit(id) {
        const o = po(id);
        const wait = needsApproval(o);
        S().patchOrder(id, { status: wait ? 'pending' : 'approved', approvedBy: wait ? null : 'auto', submittedAt: TODAY_ISO });
        audit('po.submitted', `${o.number} · ${wait ? 'waiting for approval' : 'within the limit, approved'}`, 'procurement');
        publish('procurement.po.submitted', { tenantId, po: { ...po(id) } });
        // Controlling answers with the budget position (controlling.budget.checked)
        publish('procurement.budget.request', { tenantId, po: o.number, vendor: o.vendorName, amount: toBase(poTotals(o).total, o.currency), currency: md.business.currency, fx: md.business.fx || {} });
        toast(wait ? `${o.number} sent for approval` : `${o.number} approved — within the limit`);
        return wait;
      },
      send(id) {
        const o = po(id);
        S().patchOrder(id, { status: 'sent', sentAt: TODAY_ISO });
        audit('po.sent', `${o.number} · ${o.vendorName}`, 'procurement');
        publish('procurement.po.sent', { tenantId, po: { ...po(id) } });
        toast(`${o.number} sent to ${o.vendorName}`);
      },
      cancel(id) {
        const o = po(id);
        S().patchOrder(id, { status: 'cancelled' });
        if (o.request) S().patchRequest(o.request, { status: 'approved', po: null });
        audit('po.cancelled', `${o.number} · ${o.vendorName}`, 'procurement');
        toast(`${o.number} cancelled`);
      },
      /** A rejected order goes back to draft so the buyer can change it */
      reopen(id) {
        S().patchOrder(id, { status: 'draft' });
        toast(`${po(id).number} is a draft again`);
      },
      remove(id) {
        const o = po(id);
        S().removeOrder(id);
        if (o.request) S().patchRequest(o.request, { status: 'approved', po: null });
        audit('po.deleted', `${o.number} · ${o.vendorName}`, 'procurement');
        toast(`${o.number} deleted`);
      },
      /** Goods arrived: stock lines become an Inventory receipt, service lines are just confirmed */
      receive(id, { warehouse, date, qty }) {
        const o = po(id);
        const take = o.lines.map((l) => ({ l, q: Math.min(openQty(l), Math.max(0, Number(qty[l.id]) || 0)) })).filter((x) => x.q > 0);
        if (!take.length) return { error: 'noLines' };
        if (Object.entries(qty).some(([lid, q]) => Number(q) > openQty(o.lines.find((l) => l.id === lid) || { qty: 0 }))) return { error: 'tooMany' };
        const receipt = { id: `rc${Date.now().toString(36)}`, date: date || TODAY_ISO, warehouse: warehouse || '', lines: take.map(({ l, q }) => ({ line: l.id, qty: q })), by, number: null };
        const lines = o.lines.map((l) => ({ ...l, received: (l.received || 0) + (take.find((x) => x.l.id === l.id)?.q || 0) }));
        const done = lines.every((l) => l.received >= l.qty);
        S().patchOrder(id, { lines, receipts: [...o.receipts, receipt], status: done ? 'received' : 'partial' });
        const stock = take.filter(({ l }) => l.item);
        if (stock.length)
          publish('procurement.receipt.posted', {
            tenantId,
            receipt: { id: receipt.id, po: o.id, poNumber: o.number, vendorName: o.vendorName, warehouse: receipt.warehouse, date: receipt.date, by, lines: stock.map(({ l, q }) => ({ item: l.item, qty: q, cost: round(toBase(lineNet({ ...l, qty: 1 }), o.currency), md.business.currency) })) },
          });
        const after = po(id).receipts.find((r) => r.id === receipt.id);
        audit('po.received', `${o.number} · ${take.reduce((s, x) => s + x.q, 0)} units${after?.number ? ` · ${after.number}` : ''}`, 'procurement');
        toast(after?.number ? `${o.number}: received, ${after.number} posted in Inventory` : `${o.number}: receipt recorded`);
        return { receipt: after, done };
      },
      /** A vendor bill for what was received and not billed yet (three-way match: ordered ≥ received ≥ billed) */
      recordBill(id, { vendorInvoice, date, dueDate, lines }) {
        const o = po(id);
        const take = lines.map((x) => ({ l: o.lines.find((l) => l.id === x.line), qty: Number(x.qty) || 0, price: Number(x.price) })).filter((x) => x.l && x.qty > 0);
        if (!take.length) return { error: 'noLines' };
        if (take.some((x) => x.qty > unbilledQty(x.l))) return { error: 'overBilled' };
        if (!String(vendorInvoice || '').trim()) return { error: 'noInvoice' };
        const terms = S().vendors[o.vendor]?.terms ?? S().settings.defaultTerms;
        const d = date || TODAY_ISO;
        const bill = { id: `bill${Date.now().toString(36)}`, number: md.takeCode('po-bill'), vendorInvoice: String(vendorInvoice).trim(), po: o.id, poNumber: o.number, vendor: o.vendor, vendorName: o.vendorName, currency: o.currency, date: d, dueDate: dueDate || addDays(d, terms), lines: take.map(({ l, qty, price }) => ({ line: l.id, name: l.name, unit: l.unit, qty, price: Number.isFinite(price) ? price : l.price, discount: l.discount || 0, vat: l.vat })), paid: 0, by };
        S().addBill(bill);
        S().patchOrder(id, { lines: o.lines.map((l) => ({ ...l, billed: (l.billed || 0) + (take.find((x) => x.l.id === l.id)?.qty || 0) })) });
        const priceDiff = take.some(({ l, price }) => Number.isFinite(price) && price !== l.price);
        audit('bill.recorded', `${bill.number} · ${o.vendorName} · ${bill.vendorInvoice}${priceDiff ? ' · price differs from PO' : ''}`, 'procurement');
        publish('procurement.bill.recorded', { tenantId, bill: billFact(bill) });
        toast(`${bill.number} recorded — sent to Finance`);
        return { bill, priceDiff };
      },
      /** Save (and optionally submit) a purchase request */
      saveRequest(f, submit) {
        const lines = f.lines.filter((l) => String(l.name).trim() && Number(l.qty) > 0).map((l) => ({ id: l.id, item: l.item || null, name: String(l.name).trim(), unit: l.unit || 'unit', qty: Number(l.qty), price: Number(l.price) || 0 }));
        if (!lines.length || !String(f.title).trim()) return { error: 'incomplete' };
        const old = f.id && S().requests.find((r) => r.id === f.id);
        const r = { id: f.id || `pr${Date.now().toString(36)}`, number: old?.number || md.takeCode('po-request'), title: String(f.title).trim(), requester: old?.requester || by, neededBy: f.neededBy || addDays(TODAY_ISO, 7), status: submit ? 'pending' : 'draft', source: f.source || 'manual', vendor: f.vendor || '', note: (f.note || '').trim(), lines, po: null, createdAt: old?.createdAt || TODAY_ISO };
        S().upsertRequest(r);
        audit(submit ? 'request.submitted' : 'request.saved', `${r.number} · ${r.title}`, 'procurement');
        toast(submit ? `${r.number} sent for approval` : `${r.number} saved`);
        return { request: r };
      },
      withdrawRequest(id, dispatchWithdraw) {
        const r = S().requests.find((x) => x.id === id);
        S().patchRequest(id, { status: 'draft' });
        dispatchWithdraw?.(`ap-proc-${id}`);
        audit('request.withdrawn', `${r.number} · ${r.title}`, 'procurement');
      },
      /** Vendor: a supplier in the shared directory plus Purchasing's terms */
      saveVendor(f) {
        let id = f.id;
        const fields = { name: f.name.trim(), taxCode: (f.taxCode || '').trim(), address: { street: '', ward: '', province: f.province || '' } };
        if (id) md.updatePartner(id, fields, 'procurement');
        else {
          const existing = md.partnerByName(fields.name);
          if (existing) {
            id = existing.id;
            if (!existing.roles.includes('supplier')) md.updatePartner(id, { roles: [...existing.roles, 'supplier'] }, 'procurement');
          } else id = md.addPartner({ ...fields, roles: ['supplier'], source: 'purchasing' }, 'procurement').id;
        }
        S().setVendor(id, { terms: Math.max(0, Number(f.terms) || 0), leadDays: Math.max(0, Number(f.leadDays) || 0), contact: (f.contact || '').trim(), email: (f.email || '').trim(), phone: (f.phone || '').trim(), category: (f.category || '').trim() });
        audit(f.id ? 'vendor.updated' : 'vendor.created', fields.name, 'procurement');
        toast(`${fields.name} saved`);
        return id;
      },
      setLimit(v) {
        S().setSettings({ approvalLimit: Math.max(0, Number(v) || 0) });
        audit('settings.updated', `Approval limit ${v} ${md.business.currency}`, 'procurement');
        toast('Approval limit saved');
      },
    };
    return actions;
  }, [useS, md, audit, by, toast, tenantId]);
}
