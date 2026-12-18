// Tenant billing rules, shared by the VVS portal, the tenant's Plan & billing page and the billing jobs.
// Pure functions over the VVS slice of the platform store (see data/vvs.js); nothing here touches the store.
// Server side these become the billing service and its scheduled jobs (DB plan 3.9).
import { addDays, dayDiff, parseISO, toISO } from './format';

export const HOST = 'vvs';
export const MONTHS_OF = { month: 1, year: 12 };

export const addMonths = (iso, n) => {
  const d = parseISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
};
export const periodEndOf = (start, period) => addDays(addMonths(start, MONTHS_OF[period] || 1), -1);
export const daysIn = (start, end) => dayDiff(end, start) + 1;

export const subOf = (vvs, tenantId) => vvs.subscriptions.find((s) => s.tenantId === tenantId) || null;
export const unitPrice = (vvs, plan, module) => vvs.prices[plan]?.[module] ?? 0;
/** Price of one seat for a whole billing period (a year costs settings.yearlyMonths months) */
export const periodUnit = (vvs, plan, module, period) => unitPrice(vvs, plan, module) * (period === 'year' ? vvs.settings.yearlyMonths : 1);
export const couponOf = (vvs, code) => vvs.coupons.find((c) => c.code === code) || null;

/** Paid seats of a tenant: one line per licensed module (Administration is free and shown as included) */
export function seatLines(vvs, sub, modules) {
  return modules
    .filter((m) => m.licensed && (m.seats || 0) > 0)
    .map((m) => {
      const unit = periodUnit(vvs, sub.plan, m.id, sub.period);
      return { kind: 'seat', module: m.id, seats: m.seats, unit, amount: m.seats * unit };
    });
}

export function sumLines(vvs, lines) {
  const net = lines.reduce((s, l) => s + (l.amount || 0), 0);
  const vat = Math.round((net * (Number(vvs.settings.vatPct) || 0)) / 100);
  return { net, vat, total: net + vat };
}

/** What the tenant pays per period now, and per month (MRR) */
export function quote(vvs, sub, modules) {
  if (!sub) return { lines: [], net: 0, vat: 0, total: 0, discount: 0, mrr: 0 };
  const lines = seatLines(vvs, sub, modules);
  const gross = lines.reduce((s, l) => s + l.amount, 0);
  const c = couponOf(vvs, sub.coupon);
  const discount = c ? Math.round((gross * c.pct) / 100) : 0;
  const all = discount ? [...lines, { kind: 'discount', label: c.code, amount: -discount }] : lines;
  const t = sumLines(vvs, all);
  return { lines: all, ...t, discount, mrr: Math.round(t.net / (MONTHS_OF[sub.period] || 1)) };
}

export const paidOf = (vvs, inv) => vvs.payments.filter((p) => p.invoiceId === inv.id).reduce((s, p) => s + p.amount, 0);
export const balanceOf = (vvs, inv) => Math.max(0, inv.total - paidOf(vvs, inv));
/** draft / issued / overdue / paid / void, overdue computed against the billing date */
export const invStatus = (inv, asOf) => (inv.status === 'issued' && inv.due < asOf ? 'overdue' : inv.status);
export const daysOverdue = (inv, asOf) => (inv.status === 'issued' ? Math.max(0, dayDiff(asOf, inv.due)) : 0);
export const openInvoices = (vvs, tenantId) => vvs.invoices.filter((i) => i.tenantId === tenantId && i.status === 'issued');

/** Proration of extra seats added in the middle of a paid period (decreases take effect without a credit) */
export function prorate(vvs, sub, module, delta, asOf) {
  if (!sub || sub.status === 'trial' || sub.status === 'cancelled' || delta <= 0 || !sub.periodEnd) return { amount: 0, left: 0, of: 0 };
  const of = daysIn(sub.periodStart, sub.periodEnd);
  const left = Math.max(0, Math.min(of, dayDiff(sub.periodEnd, asOf) + 1));
  return { amount: Math.round((delta * periodUnit(vvs, sub.plan, module, sub.period) * left) / of), left, of };
}

/** The invoice for one period: seats now, prorated changes not billed yet, coupon */
export function buildInvoice(vvs, sub, modules, start) {
  const end = periodEndOf(start, sub.period);
  const lines = seatLines(vvs, sub, modules);
  const pending = vvs.changes.filter((c) => c.tenantId === sub.tenantId && !c.billed && c.amount > 0);
  for (const c of pending) lines.push({ kind: 'proration', module: c.module, seats: c.to - c.from, amount: c.amount, label: c.at, changeId: c.id });
  const c = couponOf(vvs, sub.coupon);
  const gross = lines.reduce((s, l) => s + l.amount, 0);
  if (c && start <= c.until) lines.push({ kind: 'discount', label: c.code, amount: -Math.round((gross * c.pct) / 100) });
  return {
    id: `bi-${sub.tenantId}-${start}`,
    key: `inv-${sub.tenantId}-${start}`,
    tenantId: sub.tenantId,
    period: { start, end },
    issueDate: start,
    due: addDays(start, vvs.settings.netDays),
    lines,
    ...sumLines(vvs, lines),
    status: 'issued',
    changeIds: pending.map((x) => x.id),
  };
}

/** Admins of a tenant (who get billing notices) */
export const tenantAdmins = (erp) => (erp?.users || []).filter((u) => u.status === 'active' && u.access?.admin === 'org-admin').map((u) => u.id);

/** Revenue and seats across tenants for the portal */
export function portfolio(vvs, tenants, data) {
  const asOf = vvs.asOf;
  let mrr = 0;
  let seats = 0;
  let used = 0;
  for (const t of tenants) {
    if (t.id === HOST) continue;
    const erp = data[t.id];
    if (!erp) continue;
    const lic = erp.modules.filter((m) => m.licensed && m.id !== 'admin');
    seats += lic.reduce((a, m) => a + (m.seats || 0), 0);
    used += lic.reduce((a, m) => a + erp.users.filter((u) => u.status !== 'suspended' && u.access?.[m.id]).length, 0);
    const sub = subOf(vvs, t.id);
    if (sub && ['active', 'past_due'].includes(sub.status)) mrr += quote(vvs, sub, erp.modules).mrr;
  }
  const open = vvs.invoices.filter((i) => i.status === 'issued');
  const overdue = open.filter((i) => i.due < asOf);
  return {
    mrr,
    arr: mrr * 12,
    seats,
    used,
    outstanding: open.reduce((s, i) => s + balanceOf(vvs, i), 0),
    overdue: overdue.reduce((s, i) => s + balanceOf(vvs, i), 0),
    overdueCount: overdue.length,
    trialsEnding: vvs.subscriptions.filter((s) => s.status === 'trial' && s.trialEnds && dayDiff(s.trialEnds, asOf) <= 14),
  };
}

/** Payment reference that must appear in the bank transfer (matched by the operator, later by the bank feed) */
export const transferNote = (inv) => `${inv.number || inv.id} ${inv.tenantId}`.toUpperCase();
/** VietQR-style payload (EMVCo fields simplified; the demo draws it, it is not meant to be scanned) */
export const qrPayload = (bank, amount, note) => `000201010212|38|${bank.bin}|${bank.account.replace(/\s/g, '')}|54|${Math.round(amount)}|5303704|62|${note}`;

/**
 * Scheduled billing jobs as of a date: what to dispatch so the data is up to date. Idempotent: running again
 * with the result applied returns nothing new. Jobs: period invoices (00:30 on the first day of the period),
 * trial reminders and trial end, payment reminders after the due date, read-only suspension after
 * settings.suspendAfter days, and restore once nothing is that late any more.
 */
export function planJobs(vvs, tenants, data, asOf = vvs.asOf) {
  const out = [];
  const log = [];
  const s = vvs.settings;
  const sent = new Set(vvs.sent);
  const notifyAdmins = (tenantId, title, key) => {
    if (sent.has(key)) return;
    sent.add(key);
    out.push({ type: 'vvs/sent.add', key });
    for (const to of tenantAdmins(data[tenantId])) out.push({ type: 'notif/add', tenantId, n: { module: 'admin', kind: 'billing', title, page: 'admin-billing', to } });
  };
  const notifyOps = (title, key, page = 'portal-invoices') => {
    if (sent.has(key)) return;
    sent.add(key);
    out.push({ type: 'vvs/sent.add', key });
    for (const o of vvs.operators.filter((x) => x.role !== 'support')) out.push({ type: 'notif/add', tenantId: HOST, n: { module: 'portal', kind: 'billing', title, page, to: o.userId } });
  };

  for (const t of tenants) {
    if (t.id === HOST || !data[t.id]) continue;
    let sub = subOf(vvs, t.id);
    if (!sub || sub.status === 'cancelled') continue;
    const issued = [];

    // trial: reminders before the end, then the first paid period starts and its invoice goes out
    if (sub.status === 'trial' && sub.trialEnds) {
      const left = dayDiff(sub.trialEnds, asOf);
      for (const r of s.trialReminders) if (left <= r && left >= 0) notifyAdmins(t.id, `Your trial ends ${left === 0 ? 'today' : `in ${left} day${left === 1 ? '' : 's'}`} (${sub.trialEnds}). Choose how to pay in Plan & billing.`, `trial-${t.id}-${r}`);
      if (left < 0) {
        const start = addDays(sub.trialEnds, 1);
        sub = { ...sub, status: 'past_due', periodStart: start, periodEnd: periodEndOf(start, sub.period) };
        out.push({ type: 'vvs/sub.update', tenantId: t.id, patch: { status: 'past_due', periodStart: sub.periodStart, periodEnd: sub.periodEnd }, system: true });
        out.push({ type: 'platform/tenant.update', id: t.id, patch: { status: 'active', trialEnds: null }, system: true });
        const invoice = buildInvoice(vvs, sub, data[t.id].modules, start);
        if (!vvs.invoices.some((i) => i.key === invoice.key)) (out.push({ type: 'vvs/invoice.add', invoice, system: true }), issued.push(invoice));
        notifyAdmins(t.id, `Your trial has ended. The first invoice is ready in Plan & billing.`, `trial-end-${t.id}`);
        log.push(`${t.name}: trial ended, first invoice issued`);
      }
    }

    // a new period starts: invoice it (catch up if several periods passed)
    let guard = 0;
    while (['active', 'past_due', 'suspended'].includes(sub.status) && sub.periodEnd && sub.periodEnd < asOf && guard++ < 24) {
      const start = addDays(sub.periodEnd, 1);
      const invoice = buildInvoice({ ...vvs, changes: vvs.changes.filter((c) => !issued.some((i) => i.changeIds.includes(c.id))) }, sub, data[t.id].modules, start);
      sub = { ...sub, periodStart: start, periodEnd: invoice.period.end };
      out.push({ type: 'vvs/sub.update', tenantId: t.id, patch: { periodStart: sub.periodStart, periodEnd: sub.periodEnd }, system: true });
      if (!vvs.invoices.some((i) => i.key === invoice.key)) {
        out.push({ type: 'vvs/invoice.add', invoice, system: true });
        issued.push(invoice);
        notifyAdmins(t.id, `New invoice for ${start.slice(0, 7)} from Vạn Vật Số is ready in Plan & billing.`, `inv-${t.id}-${start}`);
        log.push(`${t.name}: invoice for ${start} issued`);
      }
    }

    // payment reminders, suspension and restore
    let worst = 0;
    for (const inv of openInvoices(vvs, t.id)) {
      const od = daysOverdue(inv, asOf);
      worst = Math.max(worst, od);
      for (const step of s.dunningDays) {
        if (od < step || vvs.dunning.some((d) => d.invoiceId === inv.id && d.step === step)) continue;
        out.push({ type: 'vvs/dunning.add', entry: { id: `bd-${inv.id}-${step}`, invoiceId: inv.id, step, sentAt: addDays(inv.due, step) }, system: true });
        notifyAdmins(t.id, `Reminder: invoice ${inv.number} is ${step} days overdue.`, `dun-${inv.id}-${step}`);
        log.push(`${t.name}: reminder ${step} days for ${inv.number}`);
      }
    }
    const grace = sub.graceUntil && sub.graceUntil >= asOf;
    if (worst >= s.suspendAfter && !grace && t.status !== 'suspended') {
      const late = openInvoices(vvs, t.id).find((i) => daysOverdue(i, asOf) >= s.suspendAfter);
      out.push({ type: 'platform/tenant.update', id: t.id, patch: { status: 'suspended', suspendedReason: `Invoice ${late.number} overdue ${s.suspendAfter} days`, suspendedBy: 'billing' }, system: true });
      out.push({ type: 'vvs/sub.update', tenantId: t.id, patch: { status: 'suspended', suspendedAt: asOf }, system: true });
      out.push({ type: 'vvs/audit.add', entry: { actor: 'system', action: 'tenant.suspended', target: t.id, meta: `${late.number} overdue ${s.suspendAfter} days` } });
      notifyAdmins(t.id, `Your organization is read-only: invoice ${late.number} is ${s.suspendAfter} days overdue. Pay it to restore access.`, `susp-${t.id}-${late.id}`);
      notifyOps(`${t.name} suspended: ${late.number} overdue ${s.suspendAfter} days`, `susp-ops-${t.id}-${late.id}`, 'portal-tenants');
      log.push(`${t.name}: suspended (read-only)`);
    } else if (t.status === 'suspended' && t.suspendedBy === 'billing' && (worst < s.suspendAfter || grace)) {
      out.push({ type: 'platform/tenant.update', id: t.id, patch: { status: 'active', suspendedReason: null, suspendedBy: null }, system: true });
      out.push({ type: 'vvs/sub.update', tenantId: t.id, patch: { status: worst > 0 ? 'past_due' : 'active', suspendedAt: null }, system: true });
      out.push({ type: 'vvs/audit.add', entry: { actor: 'system', action: 'tenant.restored', target: t.id, meta: grace ? `Grace until ${sub.graceUntil}` : 'Overdue invoices paid' } });
      notifyAdmins(t.id, 'Thank you: your payment is in and your organization is fully available again.', `restore-${t.id}-${asOf}-${vvs.payments.length}`);
      log.push(`${t.name}: restored`);
    } else if (t.status !== 'suspended' && sub.status !== 'trial') {
      const want = worst > 0 ? 'past_due' : 'active';
      if (sub.status !== want) out.push({ type: 'vvs/sub.update', tenantId: t.id, patch: { status: want }, system: true });
    }
  }
  return { actions: out, log };
}

/** A licence file for an on-premise installation, signed with a demo key (production: Ed25519 private key at VVS) */
export function signLicence(lic) {
  const body = JSON.stringify({ id: lic.id, customer: lic.customer, modules: lic.modules, expires: lic.expires, hardware: lic.hardware || null });
  let h = 2166136261;
  for (let i = 0; i < body.length; i++) h = Math.imul(h ^ body.charCodeAt(i), 16777619) >>> 0;
  const hex = (n) => n.toString(16).padStart(8, '0');
  return `vvs1.${hex(h)}${hex(Math.imul(h, 2654435761) >>> 0)}${hex((h ^ 0x9e3779b9) >>> 0)}`;
}

/** End a trial now: the first paid period starts on the billing date and its invoice goes out */
export function startPaidActions(vvs, sub, modules) {
  const start = vvs.asOf;
  const end = periodEndOf(start, sub.period);
  const paid = { ...sub, status: 'active', periodStart: start, periodEnd: end };
  return [
    { type: 'vvs/sub.update', tenantId: sub.tenantId, patch: { status: 'active', periodStart: start, periodEnd: end, trialEnds: null }, system: true },
    { type: 'platform/tenant.update', id: sub.tenantId, patch: { status: 'active', trialEnds: null }, system: true },
    { type: 'vvs/invoice.add', invoice: buildInvoice(vvs, paid, modules, start), system: true },
  ];
}
