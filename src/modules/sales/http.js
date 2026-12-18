// Sales on the backend (server/, adapter http). The page code is unchanged: the store keeps the same shape and the
// actions the same names. Each action changes the store at once (the page sees it straight away), then the server
// does the real work in order (number, totals, state); its answer replaces the local copy. If the server refuses,
// the person sees why and the store is read again from the server.
//   - ids: the browser makes the id of a new order or delivery note and sends it as the server's external_ref, so
//     ids never change; seeded documents carry the demo's ids (so1…).
//   - server ids and versions ride along (sid, version) so later actions can name the right row.
import { day, num } from '../../platform/api';

export const lineId = (no) => `l${no}`;

/** A server order (with lines and deliveries) → the order the pages use. Keeps what only the browser knows (address, quote). */
export function fromServerOrder(o, prev) {
  const lineOf = Object.fromEntries((o.lines || []).map((l) => [l.id, lineId(l.line_no)]));
  return {
    ...(prev ? { address: prev.address, quote: prev.quote } : {}),
    id: o.external_ref || o.id,
    sid: o.id,
    version: o.version,
    number: o.number || '',
    status: o.status,
    company: o.partner_name,
    partner: o.partner_ref || null,
    contactName: o.contact_name || '',
    currency: String(o.currency).trim(),
    owner: o.owner_code || null,
    orderDate: day(o.order_date),
    deliveryDate: day(o.delivery_date),
    deal: o.deal_ref || null,
    ...(o.quote_ref ? { quoteNumber: o.quote_ref } : {}),
    notes: o.note || '',
    lines: (o.lines || []).map((l) => ({
      id: lineId(l.line_no),
      sid: l.id,
      product: l.product_ref || null,
      name: l.name,
      unit: l.unit,
      qty: num(l.qty),
      price: num(l.unit_price),
      discount: num(l.discount_pct),
      vat: l.vat_code,
      delivered: num(l.delivered_qty),
    })),
    deliveries: (o.deliveries || []).map((d) => ({
      id: d.external_ref || d.id,
      sid: d.id,
      version: d.version,
      number: d.number,
      date: day(d.date),
      status: d.status === 'shipped' ? 'shipped' : 'delivered',
      ...(d.delivered_at ? { deliveredAt: day(d.delivered_at) } : {}),
      lines: (d.lines || []).map((x) => ({
        line: lineOf[x.order_line_id],
        qty: num(x.qty),
      })),
    })),
  };
}

/** Lines of the editor → lines the server prices (name, unit, price and VAT as typed; product linked when the server knows it) */
export async function toServerLines(api, lines) {
  const out = [];
  for (const l of lines) {
    const productId = await api.productId(l.product);
    out.push({
      ...(productId ? { productId } : {}),
      name: String(l.name).trim(),
      unit: l.unit || '',
      qty: Number(l.qty),
      unitPrice: Number(l.price) || 0,
      discountPct: Number(l.discount) || 0,
      vatCode: String(l.vat ?? '10'),
    });
  }
  return out;
}

/** Every order of the organization from the server (pages of 100) */
export async function syncSales(useS, api) {
  const prev = Object.fromEntries(useS.getState().orders.map((o) => [o.id, o]));
  const all = [];
  let cursor = null;
  do {
    const page = await api.get(`/sales/orders?full=1&limit=100${cursor ? `&cursor=${cursor}` : ''}`);
    all.push(...page.items);
    cursor = page.next;
  } while (cursor);
  const orders = all.map((o) => fromServerOrder(o, prev[o.external_ref || o.id]));
  useS.setState({ orders, synced: true });
  return orders;
}

/**
 * The actions of useSalesActions on the server. `env` brings what the local actions use: the store, the API client,
 * master data, audit, toast, publish, today, the person, i18n.
 */
export function httpSalesActions({ useS, api, md, audit, toast, publish, tenantId, me, today, addDays, remaining }) {
  const S = () => useS.getState();
  const get = (id) => S().orders.find((o) => o.id === id);
  const put = (server) => {
    const o = fromServerOrder(server, get(server.external_ref || server.id));
    S().upsert(o);
    return o;
  };
  const fail = (e) => {
    toast(e.message, { tone: 'error' });
    syncSales(useS, api).catch(() => {});
  };
  /** Queue a server call for one order; returns the promise (pages don't wait for it) */
  const later = (fn) => api.queue(fn).catch(fail);
  const clean = (lines) =>
    lines.map((l) => ({
      delivered: 0,
      ...l,
      qty: Number(l.qty),
      price: Number(l.price),
      discount: Number(l.discount) || 0,
    }));

  return {
    create(fields) {
      const id = `so${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const partner = md.partnerByName(fields.company);
      const order = {
        id,
        number: '',
        status: 'draft',
        owner: me,
        orderDate: today,
        deliveryDate: addDays(today, 7),
        deliveries: [],
        partner: partner?.id || null,
        ...fields,
        lines: clean(fields.lines).map((l) => ({ ...l, delivered: 0 })),
      };
      S().upsert(order);
      later(async () => {
        const partnerId = await api.partnerId({
          id: partner?.id,
          name: fields.company,
        });
        const body = {
          partnerId,
          externalRef: id,
          currency: fields.currency,
          orderDate: fields.orderDate || today,
          deliveryDate: fields.deliveryDate || undefined,
          note: fields.notes || '',
          contactName: fields.contactName || '',
          dealRef: fields.deal || null,
          quoteRef: fields.quoteNumber || null,
          lines: await toServerLines(api, fields.lines),
        };
        const o = put(await api.post('/sales/orders', body, `so-create-${id}`));
        audit('order.created', `${o.number || o.id} · ${o.company}`, 'sales');
        publish('sales.order.created', { tenantId, order: o });
      });
      return order;
    },
    update(id, fields) {
      S().patch(id, {
        ...fields,
        ...(fields.lines ? { lines: clean(fields.lines) } : {}),
      });
      later(async () => {
        const o = get(id);
        const partner = md.partnerByName(fields.company || o.company);
        const body = {
          version: o.version,
          partnerId: await api.partnerId({
            id: partner?.id,
            name: fields.company || o.company,
          }),
          currency: fields.currency,
          orderDate: fields.orderDate,
          deliveryDate: fields.deliveryDate || undefined,
          note: fields.notes ?? undefined,
          contactName: fields.contactName ?? undefined,
          dealRef: fields.deal ?? undefined,
          quoteRef: fields.quoteNumber ?? undefined,
          ...(fields.lines ? { lines: await toServerLines(api, fields.lines) } : {}),
        };
        put(await api.patch(`/sales/orders/${o.sid}`, body));
      });
    },
    confirm(id) {
      S().patch(id, { status: 'confirmed', confirmedAt: today });
      later(async () => {
        const before = get(id);
        const o = put(
          await api.post(`/sales/orders/${before.sid}/confirm`, {
            version: before.version,
          }),
        );
        audit('order.confirmed', `${o.number} · ${o.company}`, 'sales');
        publish('sales.order.confirmed', { tenantId, order: o });
        toast(`${o.number} confirmed`);
      });
    },
    cancel(id) {
      S().patch(id, { status: 'cancelled' });
      later(async () => {
        const before = get(id);
        const o = put(
          await api.post(`/sales/orders/${before.sid}/cancel`, {
            version: before.version,
          }),
        );
        audit('order.cancelled', `${o.number} · ${o.company}`, 'sales');
        toast(`${o.number} cancelled`);
      });
    },
    remove(id) {
      const o = get(id);
      S().remove(id);
      later(async () => {
        if (o.sid) await api.del(`/sales/orders/${o.sid}?version=${o.version}`);
        audit('order.deleted', `${o.number || 'Draft'} · ${o.company}`, 'sales');
      });
    },
    /** Ship what's left (or the given qty per line) on a new delivery note; the customer confirms receipt with delivered() */
    ship(id, qtys) {
      const o = get(id);
      const lines = o.lines
        .map((l) => ({
          line: l.id,
          qty: Math.min(remaining(l), qtys?.[l.id] ?? remaining(l)),
        }))
        .filter((x) => x.qty > 0);
      if (!lines.length) return null;
      const dv = {
        id: `dv${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        number: '',
        date: today,
        status: 'shipped',
        lines,
      };
      const next = o.lines.map((l) => ({
        ...l,
        delivered: (l.delivered || 0) + (lines.find((x) => x.line === l.id)?.qty || 0),
      }));
      S().patch(id, {
        lines: next,
        deliveries: [...o.deliveries, dv],
        status: 'delivering',
      });
      later(async () => {
        const cur = get(id);
        // line ids of the browser → server line ids, by position (the server numbers lines 1…n in the editor's order)
        const sent = lines.map((x) => ({
          orderLineId: cur.lines[o.lines.findIndex((l) => l.id === x.line)]?.sid,
          qty: x.qty,
        }));
        const r = await api.post(`/sales/orders/${cur.sid}/deliveries`, { status: 'shipped', externalRef: dv.id, date: today, lines: sent }, `dv-ship-${dv.id}`);
        const after = put(r.order);
        audit('delivery.shipped', `${r.delivery.number} · ${after.number}`, 'sales');
        toast(`${r.delivery.number} shipped for ${after.number}`);
      });
      return dv;
    },
    delivered(id, dvId) {
      const o = get(id);
      const deliveries = o.deliveries.map((d) => (d.id === dvId ? { ...d, status: 'delivered', deliveredAt: today } : d));
      const done = o.lines.every((l) => remaining(l) === 0) && deliveries.every((d) => d.status === 'delivered');
      S().patch(id, { deliveries, status: done ? 'delivered' : 'delivering' });
      later(async () => {
        const cur = get(id);
        const d = cur.deliveries.find((x) => x.id === dvId);
        const r = await api.post(`/sales/orders/${cur.sid}/deliveries/${d.sid}/confirm`, { version: d.version, date: today });
        const after = put(r.order);
        audit('delivery.delivered', `${r.delivery.number} · ${after.number}`, 'sales');
        if (r.orderStatus === 'delivered') publish('sales.order.delivered', { tenantId, order: after });
        toast(r.orderStatus === 'delivered' ? `${after.number} fully delivered` : `${r.delivery.number} delivered`);
      });
    },
  };
}
