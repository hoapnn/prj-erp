// Sales report maths (pure): what was booked, to whom, of what, by whom, and how well it was delivered.
// "Booked" = orders confirmed, being delivered or delivered; drafts are pipeline, cancelled ones are counted apart.
import { lineNet, lineTotals } from '../../ui/lines';
import { bucketMonths, groupSum, monthKeys, rangeStart, share } from '../../platform/report/aggregate';
import { dayDiffISO } from '../../platform/report/dates';

export const BOOKED = ['confirmed', 'delivering', 'delivered'];
const net = (o) => lineTotals(o.lines).net;

/** Day an order was completed: the latest delivery (delivered date, else shipped date), or null */
export const completedOn = (o) => {
  const days = (o.deliveries || []).map((d) => d.deliveredAt || d.date).filter(Boolean).sort();
  return days.length ? days.at(-1) : null;
};

/** The currency with the most booked value in the range: reports add up one currency only */
export function primaryCurrency(orders) {
  const sums = groupSum(orders.filter((o) => BOOKED.includes(o.status)), (o) => o.currency, net);
  return sums[0]?.key || orders[0]?.currency || 'USD';
}

/**
 * range: 'month' | 'quarter' | 'year' | '12m' | 'all' (by order date). Returns everything the Reports page shows.
 * Orders in another currency than `currency` are left out and counted in `skipped`.
 */
export function salesReport(orders, { range = 'year', today, currency } = {}) {
  const from = rangeStart(range, today);
  const cur = currency || primaryCurrency(orders);
  const inRange = orders.filter((o) => o.orderDate >= from && o.orderDate <= today);
  const skipped = inRange.filter((o) => o.currency !== cur).length;
  const mine = inRange.filter((o) => o.currency === cur);
  const booked = mine.filter((o) => BOOKED.includes(o.status));
  const drafts = mine.filter((o) => o.status === 'draft');
  const cancelled = mine.filter((o) => o.status === 'cancelled');
  const bookedNet = booked.reduce((s, o) => s + net(o), 0);

  const qtyOrdered = booked.reduce((s, o) => s + o.lines.reduce((x, l) => x + (Number(l.qty) || 0), 0), 0);
  const qtyDelivered = booked.reduce((s, o) => s + o.lines.reduce((x, l) => x + (Number(l.delivered) || 0), 0), 0);
  const done = booked.filter((o) => o.status === 'delivered' && completedOn(o));
  const onTime = done.filter((o) => completedOn(o) <= o.deliveryDate);
  const lead = done.map((o) => dayDiffISO(o.orderDate, completedOn(o)));
  const open = booked.filter((o) => o.status !== 'delivered');
  const overdue = open.filter((o) => o.deliveryDate < today);

  const months = monthKeys(range === 'month' ? 1 : range === 'quarter' ? 3 : 12, today);
  const byMonth = bucketMonths(booked, (o) => o.orderDate, net, months);
  const byCustomer = groupSum(booked, (o) => o.company, net);
  const lines = booked.flatMap((o) => o.lines.map((l) => ({ name: l.name, net: lineNet(l), qty: Number(l.qty) || 0 })));
  const byProduct = groupSum(lines, (l) => l.name, (l) => l.net).map((g) => ({ ...g, qty: lines.filter((l) => l.name === g.key).reduce((s, l) => s + l.qty, 0) }));
  const byOwner = groupSum(booked, (o) => o.owner, net);

  return {
    currency: cur,
    skipped,
    from,
    kpi: {
      bookedNet,
      bookedCount: booked.length,
      avgOrder: booked.length ? bookedNet / booked.length : 0,
      pipelineNet: drafts.reduce((s, o) => s + net(o), 0),
      pipelineCount: drafts.length,
      cancelledCount: cancelled.length,
      cancelRate: share(cancelled.length, booked.length + cancelled.length),
      fillRate: share(qtyDelivered, qtyOrdered),
      onTimeRate: done.length ? share(onTime.length, done.length) : null,
      avgLeadDays: lead.length ? Math.round((lead.reduce((s, d) => s + d, 0) / lead.length) * 10) / 10 : null,
      openCount: open.length,
      overdueCount: overdue.length,
    },
    months,
    byMonth,
    byCustomer,
    byProduct,
    byOwner,
    bookedNet,
  };
}
