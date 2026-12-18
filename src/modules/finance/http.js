// Finance on the backend (server/, adapter http): invoices, receipts and the ready-to-invoice queue live on the server;
// vendor bills, asset journal and payment terms stay in the browser store (Purchasing and Assets aren't on the server yet).
// Same pattern as Sales (modules/sales/http.js): the store changes at once, the server call follows in order and its
// answer replaces the local copy; ids made in the browser travel as external_ref so they never change.
//   - Deleting a payment on the server is a reversal receipt (a receipt is never deleted, E4): the pair is left out of
//     the payments list, so balances and the CRM commission come out as before.
//   - Deleting a draft invoice cancels it on the server (kept, no number) and leaves the list.
import { day, num } from '../../platform/api';
import { round } from './logic';

const lineId = (no) => `l${no}`;
// server state → the status the pages use (paid/partial come from the payments, as in the browser store)
const STATUS = {
  draft: 'draft',
  issued: 'issued',
  partial: 'issued',
  paid: 'issued',
  void: 'void',
  replaced: 'void',
};

/** A server invoice (with lines and receipts) → the invoice the pages use; null for a cancelled draft */
export function fromServerInvoice(i, prev) {
  const status = STATUS[i.status];
  if (!status) return null;
  const created = day(i.created_at);
  return {
    ...(prev ? { notes: prev.notes } : {}),
    id: i.external_ref || i.id,
    sid: i.id,
    version: i.version,
    number: i.number || null,
    status,
    company: i.partner_name,
    partner: i.partner_ref || null,
    contactName: i.contact_name || '',
    currency: String(i.currency).trim(),
    owner: i.owner_code || null,
    deal: i.deal_ref || null,
    ...(i.order_ref ? { order: i.order_ref, orderNumber: i.order_number } : {}),
    issueDate: day(i.issue_date) || created,
    dueDate: day(i.due_date) || (created && addDays(created, i.payment_term_days || 0)),
    ...(i.void_reason ? { voidReason: i.void_reason } : {}),
    lines: (i.lines || []).map((l) => ({
      id: lineId(l.line_no),
      product: l.product_ref || null,
      name: l.name,
      unit: l.unit,
      qty: num(l.qty),
      price: num(l.unit_price),
      discount: num(l.discount_pct),
      vat: l.vat_code,
    })),
  };
}

/** Receipts of a server invoice → payments the pages use; a reversed receipt and its reversal are both left out */
export function paymentsOf(i, inv) {
  const receipts = i.receipts || [];
  const reversed = new Set(receipts.filter((r) => r.reversal_of).map((r) => r.reversal_of));
  return receipts
    .filter((r) => r.kind !== 'reversal' && !reversed.has(r.id))
    .map((r) => ({
      id: r.external_ref || r.id,
      sid: r.id,
      number: r.number,
      invoice: inv.id,
      company: inv.company,
      date: day(r.date),
      amount: num(r.amount),
      currency: inv.currency,
      method: r.method,
      ref: r.ref || '',
      by: r.created_by_code || null,
    }));
}

/** An entry of the server's ready-to-invoice queue → the order fact the Finance pages keep */
export function fromServerQueue(q) {
  return {
    id: q.order_ref,
    sid: q.order_id,
    number: q.order_number,
    company: q.partner_name,
    partner: q.partner_ref || null,
    currency: String(q.currency).trim(),
    owner: q.owner_code || null,
    deal: q.deal_ref || null,
    contactName: q.contact_name || '',
    lines: (q.lines || []).map((l) => ({
      id: lineId(l.line_no),
      product: l.product_ref || null,
      name: l.name,
      unit: l.unit,
      qty: num(l.qty),
      delivered: num(l.delivered_qty),
      price: num(l.unit_price),
      discount: num(l.discount_pct),
      vat: l.vat_code,
    })),
  };
}

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The queue as the pages see it: the server's plus orders announced in this browser, less skipped and invoiced ones */
export function mergeQueue(local, server, invoices, skipped) {
  const q = { ...local, ...Object.fromEntries(server.map((o) => [o.id, o])) };
  for (const id of Object.keys(q)) if (skipped?.[id] || invoices.some((i) => i.order === id && i.status !== 'void')) delete q[id];
  return q;
}

/** Invoices, payments and the queue from the server */
export async function syncFinance(useF, api) {
  const prev = Object.fromEntries(useF.getState().invoices.map((i) => [i.id, i]));
  const [rows, queue] = await Promise.all([api.get('/finance/invoices?full=1'), api.get('/finance/invoice-queue')]);
  const invoices = [];
  const payments = [];
  for (const r of rows) {
    const inv = fromServerInvoice(r, prev[r.external_ref || r.id]);
    if (!inv) continue;
    invoices.push(inv);
    payments.push(...paymentsOf(r, inv));
  }
  payments.sort((a, b) => b.date.localeCompare(a.date) || String(b.number).localeCompare(String(a.number)));
  const s = useF.getState();
  useF.setState({
    invoices,
    payments,
    queue: mergeQueue(s.queue, queue.map(fromServerQueue), invoices, s.skipped),
    synced: true,
  });
}

/** The actions of useFinanceActions for invoices and receipts on the server (bills and terms stay local: see store.jsx) */
export function httpFinanceActions({ useF, api, audit, toast, publish, tenantId, me, today, paymentFact, withBalance, md }) {
  const S = () => useF.getState();
  const get = (id) => S().invoices.find((i) => i.id === id);
  const put = (server) => {
    const inv = fromServerInvoice(server, get(server.external_ref || server.id));
    if (!inv) {
      S().remove(server.external_ref || server.id);
      return null;
    }
    S().upsert(inv);
    // this invoice's payments as the server has them
    const mine = paymentsOf(server, inv);
    useF.setState((st) => ({
      payments: [
        ...mine.filter((p) => !st.payments.some((x) => x.id === p.id)),
        ...st.payments.filter((p) => p.invoice !== inv.id || mine.some((x) => x.id === p.id)).map((p) => mine.find((x) => x.id === p.id) || p),
      ],
    }));
    return inv;
  };
  const fail = (e) => {
    toast(e.message, e.code === 'approval_pending' ? {} : { tone: 'error' });
    syncFinance(useF, api).catch(() => {});
  };
  const later = (fn) => api.queue(fn).catch(fail);
  const clean = (lines) =>
    lines.map((l) => ({
      ...l,
      qty: Number(l.qty),
      price: Number(l.price),
      discount: Number(l.discount) || 0,
    }));
  const serverLines = (lines) =>
    Promise.all(
      clean(lines).map(async (l) => {
        const productId = await api.productId(l.product);
        return {
          ...(productId ? { productId } : {}),
          name: String(l.name).trim(),
          unit: l.unit || '',
          qty: l.qty,
          unitPrice: l.price,
          discountPct: l.discount,
          vatCode: String(l.vat ?? '10'),
        };
      }),
    );
  const localId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

  const create = (fields) => {
    const id = localId('inv');
    const inv = {
      id,
      number: null,
      status: 'draft',
      issueDate: today,
      dueDate: addDays(today, S().terms),
      createdBy: me,
      contactName: '',
      ...fields,
      lines: clean(fields.lines),
    };
    S().upsert(inv);
    later(async () => {
      const partner = md.partnerByName(fields.company);
      const body = {
        partnerId: await api.partnerId({
          id: partner?.id,
          name: fields.company,
        }),
        ownerId: (await api.userId(fields.owner)) || null,
        contactName: fields.contactName || '',
        dealRef: fields.deal || null,
        currency: fields.currency,
        externalRef: id,
        lines: await serverLines(fields.lines),
      };
      const made = put(await api.post('/finance/invoices', body, `inv-create-${id}`));
      audit('invoice.drafted', `${made.company}`, 'finance');
    });
    return inv;
  };

  return {
    create,
    fromOrder(order) {
      const existing = S().invoices.find((i) => i.order === order.id && i.status !== 'void');
      if (existing) return existing;
      const id = localId('inv');
      const lines = order.lines
        .map((l) => ({
          id: l.id,
          product: l.product,
          name: l.name,
          unit: l.unit,
          qty: l.delivered ?? l.qty,
          price: l.price,
          discount: l.discount || 0,
          vat: l.vat,
        }))
        .filter((l) => l.qty > 0);
      const inv = {
        id,
        number: null,
        status: 'draft',
        issueDate: today,
        dueDate: addDays(today, S().terms),
        createdBy: me,
        company: order.company,
        contactName: order.contactName || '',
        currency: order.currency,
        owner: order.owner,
        deal: order.deal || null,
        order: order.id,
        orderNumber: order.number,
        lines,
      };
      S().upsert(inv);
      S().dequeue(order.id);
      later(async () => {
        const made = put(await api.post('/finance/invoices', { orderId: order.id, externalRef: id }, `inv-order-${id}`));
        audit('invoice.drafted', `${made.company} · ${made.orderNumber}`, 'finance');
      });
      return inv;
    },
    skip(orderId) {
      S().dequeue(orderId);
      useF.setState((st) => ({
        skipped: { ...(st.skipped || {}), [orderId]: true },
      }));
    },
    update(id, fields) {
      S().patch(id, {
        ...fields,
        ...(fields.lines ? { lines: clean(fields.lines) } : {}),
      });
      later(async () => {
        const inv = get(id);
        put(
          await api.patch(`/finance/invoices/${inv.sid}`, {
            version: inv.version,
            contactName: fields.contactName ?? undefined,
            ...(fields.lines && !inv.order ? { lines: await serverLines(fields.lines) } : {}),
          }),
        );
      });
    },
    /** Number and send the invoice (the server gives the number, the issue date and the due date) */
    issue(id) {
      S().patch(id, { status: 'issued', issuedBy: me });
      later(async () => {
        const before = get(id);
        const inv = put(
          await api.post(`/finance/invoices/${before.sid}/issue`, {
            version: before.version,
          }),
        );
        audit('invoice.issued', `${inv.number} · ${inv.company}`, 'finance');
        publish('finance.invoice.issued', { tenantId, invoice: inv });
        toast(`${inv.number} issued to ${inv.company}`);
      });
      return null;
    },
    void(id, reason) {
      S().patch(id, {
        status: 'void',
        voidReason: reason || '',
        voidedAt: today,
      });
      later(async () => {
        const before = get(id);
        const inv = put(
          await api.post(`/finance/invoices/${before.sid}/void`, {
            reason: (reason || '').trim().length >= 3 ? reason.trim() : 'Huỷ hoá đơn',
            version: before.version,
          }),
        );
        audit('invoice.voided', `${inv.number} · ${inv.company}${reason ? ` · ${reason}` : ''}`, 'finance');
        toast(`${inv.number} voided`);
      });
    },
    remove(id) {
      const inv = get(id);
      S().remove(id);
      later(async () => {
        if (inv.sid)
          await api.post(`/finance/invoices/${inv.sid}/void`, {
            reason: 'Xoá bản nháp',
            version: inv.version,
          });
        audit('invoice.deleted', `Draft · ${inv.company}`, 'finance');
      });
    },
    /** Money received against an invoice: receipt number from the server, then the CRM hears of it */
    pay(invoiceId, { amount, date, method, ref }) {
      const inv = get(invoiceId);
      const before = withBalance(inv, S().payments);
      const p = {
        id: localId('pay'),
        number: '',
        invoice: inv.id,
        company: inv.company,
        date: date || today,
        amount: round(Number(amount), inv.currency),
        currency: inv.currency,
        method,
        ref: ref || '',
        by: me,
      };
      S().addPayment(p);
      later(async () => {
        const cur = get(invoiceId);
        const r = await api.post(
          '/finance/receipts',
          {
            invoiceId: cur.sid,
            amount: p.amount,
            date: p.date,
            method: ['cash', 'bank', 'card'].includes(method) ? method : 'other',
            ref: p.ref,
            externalRef: p.id,
          },
          `pay-${p.id}`,
        );
        const after = put(r.invoice);
        const paid = S().payments.find((x) => x.id === p.id) || {
          ...p,
          number: r.receipt.number,
        };
        const bal = withBalance(after, S().payments);
        audit('payment.recorded', `${paid.number} · ${after.number} · ${after.company}`, 'finance');
        publish('finance.payment.recorded', {
          tenantId,
          payment: paymentFact(paid, after),
        });
        if (bal.balance <= 0 && before.balance > 0) publish('finance.invoice.paid', { tenantId, invoice: { ...after } });
        toast(bal.balance <= 0 ? `${after.number} paid in full` : `${paid.number} recorded`);
      });
      return p;
    },
    /** A receipt is never deleted on the server: it is reversed by a negative receipt (E4) */
    removePayment(id) {
      const p = S().payments.find((x) => x.id === id);
      S().removePayment(id);
      publish('finance.payment.deleted', { tenantId, payment: { id } });
      later(async () => {
        const r = await api.post(`/finance/receipts/${p.sid}/reverse`, { reason: 'Xoá phiếu thu trên giao diện', date: today }, `pay-reverse-${p.id}`);
        for (const x of r.invoices || []) put(x);
        audit('payment.deleted', `${p.number} · ${p.company}`, 'finance');
        toast(`${p.number} deleted`);
      });
    },
  };
}
