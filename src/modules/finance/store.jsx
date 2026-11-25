// Finance module store: one zustand store per organization, persisted as vvs-finance-v1:<tenant>.
// Invoices are made from delivered Sales orders (or by hand), payments are recorded against invoices, and
// every payment is published so the CRM can pay commission on money actually collected.
import { createContext, useContext, useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO, addDays, dayDiff } from '../../platform/format';
import { useAccess, useAudit, useMasterData, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { lineTotals } from '../../ui/LinesEditor';
import { TERMS, seedFinance } from './data/seed';

const fresh = (tenantId) => ({ ...seedFinance(tenantId), queue: {}, terms: TERMS[tenantId] || 30 });

const stores = {};
/** The store of one organization (created on first use) */
export function financeStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...fresh(tenantId),
        upsert: (inv) => set((s) => ({ invoices: s.invoices.some((x) => x.id === inv.id) ? s.invoices.map((x) => (x.id === inv.id ? inv : x)) : [inv, ...s.invoices] })),
        patch: (id, p) => set((s) => ({ invoices: s.invoices.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        remove: (id) => set((s) => ({ invoices: s.invoices.filter((x) => x.id !== id) })),
        addPayment: (p) => set((s) => ({ payments: [p, ...s.payments] })),
        removePayment: (id) => set((s) => ({ payments: s.payments.filter((x) => x.id !== id) })),
        enqueue: (order) => set((s) => ({ queue: { ...s.queue, [order.id]: order } })),
        dequeue: (orderId) => set((s) => ({ queue: Object.fromEntries(Object.entries(s.queue).filter(([k]) => k !== orderId)) })),
        setTerms: (terms) => set({ terms }),
        reset: () => set(fresh(tenantId)),
      }),
      { name: `vvs-finance-v1:${tenantId}`, partialize: (s) => ({ invoices: s.invoices, payments: s.payments, queue: s.queue, terms: s.terms }) },
    ),
  );
  return stores[tenantId];
}

/** What the CRM needs to credit a payment to the sales rep: the net (VAT-free) share of the money received */
export function paymentFact(p, inv) {
  const x = lineTotals(inv.lines);
  return { id: p.id, number: p.number, date: p.date, amount: p.amount, currency: p.currency, company: p.company, invoice: inv.id, invoiceNumber: inv.number, owner: inv.owner || null, deal: inv.deal || null, net: x.total > 0 ? (p.amount * x.net) / x.total : 0 };
}

/** Background service (runs while Finance is switched on for the organization, whoever is signed in) */
export function FinanceService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useF = financeStore(tenantId);
  const notes = useNotifications('finance');
  const snapshot = () => {
    const { invoices, payments } = useF.getState();
    publish('finance.payments.snapshot', { tenantId, payments: payments.map((p) => invoices.find((i) => i.id === p.invoice) && paymentFact(p, invoices.find((i) => i.id === p.invoice))).filter(Boolean) });
  };
  // an order fully delivered in Sales is ready to invoice
  useEvent('sales.order.delivered', (e) => {
    const { order } = e.payload;
    if (e.payload.tenantId !== tenantId || useF.getState().invoices.some((i) => i.order === order.id && i.status !== 'void')) return;
    useF.getState().enqueue(order);
    notes.add({ kind: 'invoice', title: `${order.number} delivered to ${order.company} — ready to invoice`, page: 'finance', params: { queue: order.id } });
  });
  useEvent('finance.payments.request', (e) => e.payload.tenantId === tenantId && snapshot());
  useEvent('platform.reset', () => {
    useF.getState().reset();
    snapshot();
  });
  useEffect(snapshot, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const Ctx = createContext(null);
/** Mounted by the shell while the person can use Finance */
export function FinanceProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={financeStore(state.tenant.id)}>{children}</Ctx.Provider>;
}

const EMPTY = { invoices: [], payments: [], queue: {}, terms: 30 };
export const useFinance = (selector = (s) => s) => {
  const useF = useContext(Ctx);
  return useF ? useF(selector) : selector(EMPTY);
};
export const useFinanceAvailable = () => !!useContext(Ctx);

// status → [label key, pill tone]
export const INVOICE_STATUS = {
  draft: ['finance.status.draft', 'grey'],
  open: ['finance.status.open', 'blue'],
  partial: ['finance.status.partial', 'violet'],
  overdue: ['finance.status.overdue', 'red'],
  paid: ['finance.status.paid', 'green'],
  void: ['finance.status.void', 'grey'],
};
const round = (n, cur) => (cur === 'VND' ? Math.round(n) : Math.round(n * 100) / 100);

/** An invoice with what's been paid, what's left and where it stands today */
export function withBalance(inv, payments) {
  const x = lineTotals(inv.lines);
  const mine = payments.filter((p) => p.invoice === inv.id);
  const paid = round(mine.reduce((s, p) => s + p.amount, 0), inv.currency);
  const balance = round(Math.max(0, x.total - paid), inv.currency);
  const late = inv.status === 'issued' && balance > 0 ? -dayDiff(inv.dueDate) : 0;
  const status = inv.status !== 'issued' ? inv.status : balance <= 0 ? 'paid' : late > 0 ? 'overdue' : paid > 0 ? 'partial' : 'open';
  return { ...inv, totals: x, total: round(x.total, inv.currency), paid, balance, late, state: status, payments: mine };
}

/** Every invoice with its balance (Finance users see every customer) */
export function useInvoices() {
  const invoices = useFinance((s) => s.invoices);
  const payments = useFinance((s) => s.payments);
  return useMemo(() => invoices.map((i) => withBalance(i, payments)), [invoices, payments]);
}

/** Amounts in another currency → the organization's currency, at the rate in business settings */
export function useToBase() {
  const md = useMasterData();
  const { currency: base, fx = {} } = md.business;
  return useMemo(() => (amount, cur) => (cur === base ? amount : base === 'VND' ? amount * (fx[cur] || 1) : cur === 'VND' ? amount / (fx[base] || 1) : amount), [base, fx]);
}

export const AGING = [
  ['current', (d) => d <= 0],
  ['d30', (d) => d > 0 && d <= 30],
  ['d60', (d) => d > 30 && d <= 60],
  ['d90', (d) => d > 60 && d <= 90],
  ['d90p', (d) => d > 90],
];
export const agingBucket = (late) => AGING.find(([, f]) => f(late))[0];

/** Everything that changes invoices and payments: numbering, audit log, events */
export function useFinanceActions() {
  const useF = useContext(Ctx);
  const md = useMasterData();
  const audit = useAudit();
  const access = useAccess();
  const { toast } = useUi();
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  return useMemo(() => {
    const S = () => useF.getState();
    const get = (id) => S().invoices.find((i) => i.id === id);
    const clean = (lines) => lines.map((l) => ({ ...l, qty: Number(l.qty), price: Number(l.price), discount: Number(l.discount) || 0 }));
    const create = (fields) => {
      const inv = { id: `inv${Date.now().toString(36)}`, number: null, status: 'draft', issueDate: TODAY_ISO, dueDate: addDays(TODAY_ISO, S().terms), createdBy: access.me.id, contactName: '', ...fields, lines: clean(fields.lines) };
      S().upsert(inv);
      audit('invoice.drafted', `${inv.company}${inv.orderNumber ? ` · ${inv.orderNumber}` : ''}`, 'finance');
      return inv;
    };
    return {
      create,
      /** A draft invoice for what a Sales order delivered */
      fromOrder(order) {
        const existing = S().invoices.find((i) => i.order === order.id && i.status !== 'void');
        if (existing) return existing;
        const lines = order.lines.map((l) => ({ id: l.id, product: l.product, name: l.name, unit: l.unit, qty: l.delivered ?? l.qty, price: l.price, discount: l.discount || 0, vat: l.vat })).filter((l) => l.qty > 0);
        const inv = create({ company: order.company, contactName: order.contactName || '', currency: order.currency, owner: order.owner, deal: order.deal || null, order: order.id, orderNumber: order.number, lines });
        S().dequeue(order.id);
        return inv;
      },
      skip: (orderId) => S().dequeue(orderId),
      update(id, fields) {
        S().patch(id, { ...fields, ...(fields.lines ? { lines: clean(fields.lines) } : {}) });
      },
      /** Give the invoice its number and send it: from here on it can only be paid or voided */
      issue(id) {
        const inv = get(id);
        const number = md.takeCode('invoice');
        const due = inv.dueDate && inv.dueDate > TODAY_ISO ? inv.dueDate : addDays(TODAY_ISO, S().terms);
        S().patch(id, { status: 'issued', number, issueDate: TODAY_ISO, dueDate: due, issuedBy: access.me.id });
        audit('invoice.issued', `${number} · ${inv.company}`, 'finance');
        publish('finance.invoice.issued', { tenantId, invoice: { ...inv, number, status: 'issued' } });
        toast(`${number} issued to ${inv.company}`);
        return number;
      },
      void(id, reason) {
        const inv = get(id);
        S().patch(id, { status: 'void', voidReason: reason || '', voidedAt: TODAY_ISO });
        audit('invoice.voided', `${inv.number} · ${inv.company}${reason ? ` · ${reason}` : ''}`, 'finance');
        toast(`${inv.number} voided`);
      },
      remove(id) {
        const inv = get(id);
        S().remove(id);
        audit('invoice.deleted', `Draft · ${inv.company}`, 'finance');
      },
      /** Money received against an invoice */
      pay(invoiceId, { amount, date, method, ref }) {
        const inv = get(invoiceId);
        const before = withBalance(inv, S().payments);
        const p = { id: `pay${Date.now().toString(36)}`, number: md.takeCode('receipt'), invoice: inv.id, company: inv.company, date: date || TODAY_ISO, amount: round(Number(amount), inv.currency), currency: inv.currency, method, ref: ref || '', by: access.me.id };
        S().addPayment(p);
        const after = withBalance(inv, S().payments);
        audit('payment.recorded', `${p.number} · ${inv.number} · ${inv.company}`, 'finance');
        publish('finance.payment.recorded', { tenantId, payment: paymentFact(p, inv) });
        if (after.balance <= 0 && before.balance > 0) publish('finance.invoice.paid', { tenantId, invoice: { ...inv } });
        toast(after.balance <= 0 ? `${inv.number} paid in full` : `${p.number} recorded`);
        return p;
      },
      removePayment(id) {
        const p = S().payments.find((x) => x.id === id);
        S().removePayment(id);
        audit('payment.deleted', `${p.number} · ${p.company}`, 'finance');
        publish('finance.payment.deleted', { tenantId, payment: { id } });
        toast(`${p.number} deleted`);
      },
      setTerms: (d) => S().setTerms(Math.max(0, Math.min(180, Number(d) || 0))),
    };
  }, [useF, md, audit, access.me.id, toast, tenantId]);
}
