// Field service rules (pure, unit tested): warranty and AMC cover, technician ranking for dispatch, billing of a visit,
// SLA escalation and first-time-fix rate.
import { addDays } from '../../platform/format';
import { slaState } from '../../platform/service/sla';

export const VAT = 0.1;
export const round = (n) => Math.round(n);

/** end date of the factory warranty (sold date + months) */
export const warrantyEnd = (unit) => {
  const d = new Date(`${unit.soldOn}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + (unit.warrantyMonths || 0));
  return d.toISOString().slice(0, 10);
};

/** 'warranty' | 'amc' | 'chargeable' for a unit on a date; an AMC contract covers labour (parts are charged) */
export function coverage(unit, contracts, onDate) {
  if (!unit) return { kind: 'chargeable', until: null };
  const end = warrantyEnd(unit);
  if (onDate <= end) return { kind: 'warranty', until: end };
  const c = (contracts || []).find((x) => x.unit === unit.id && x.from <= onDate && onDate <= x.to);
  if (c) return { kind: 'amc', until: c.to, contract: c.id };
  return { kind: 'chargeable', until: null };
}

/** great-circle distance in km */
export function km(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/**
 * Technicians who have the skill and are not off duty, best first: nearest, then the lightest load.
 * score = distance km + 5 per open job; a van that holds the needed part gets -8.
 */
export function rankTechs({ ticket, techs, open, vans }) {
  return techs
    .filter((t) => t.status !== 'off' && (!ticket.skill || t.skills.includes(ticket.skill)))
    .map((t) => {
      const load = open.filter((x) => x.tech === t.id).length;
      const distance = ticket.geo ? km(t.geo, ticket.geo) : 0;
      const hasPart = ticket.part && (vans?.[t.id]?.[ticket.part] || 0) > 0;
      return { tech: t, load, distance, hasPart: !!hasPart, score: Math.round((distance + load * 5 - (hasPart ? 8 : 0)) * 10) / 10 };
    })
    .sort((a, b) => a.score - b.score);
}

/** Price of a visit: labour + travel + parts, by cover. Warranty is free, AMC charges parts only. */
export function bill({ cover, hours, rate, travelKm, kmRate, parts }) {
  const labor = round(hours * rate);
  const travel = round(travelKm * kmRate);
  const partsTotal = (parts || []).reduce((s, p) => s + p.qty * p.price, 0);
  const lines = { labor, travel, parts: partsTotal };
  const charged = cover === 'warranty' ? { labor: 0, travel: 0, parts: 0 } : cover === 'amc' ? { labor: 0, travel: 0, parts: partsTotal } : lines;
  const net = charged.labor + charged.travel + charged.parts;
  const vat = round(net * VAT);
  return { lines, charged, net, vat, total: net + vat, waived: lines.labor + lines.travel + lines.parts - net };
}

/** 0 = fine, 1 = at risk (tell the dispatcher), 2 = breached (tell the manager) */
export function escalation(ticket, now) {
  if (['done', 'closed', 'cancelled'].includes(ticket.status)) return 0;
  const s = slaState({ openedAt: ticket.openedAt, dueAt: ticket.dueAt, resolvedAt: ticket.resolvedAt }, now);
  return s === 'breached' ? 2 : s === 'at_risk' ? 1 : 0;
}

/** share of closed visits that fixed the problem on the first trip */
export function firstTimeFix(tickets) {
  const done = tickets.filter((t) => ['done', 'closed'].includes(t.status));
  if (!done.length) return null;
  return Math.round((done.filter((t) => (t.visits || 1) === 1 && t.fixed !== false).length / done.length) * 100);
}

/** share of resolved tickets that met their SLA */
export function slaMet(tickets) {
  const done = tickets.filter((t) => t.resolvedAt);
  if (!done.length) return null;
  return Math.round((done.filter((t) => t.resolvedAt <= t.dueAt).length / done.length) * 100);
}

/** next AMC renewals inside `days` */
export const renewals = (contracts, today, days = 60) => contracts.filter((c) => c.to >= today && c.to <= addDays(today, days));

/** parts a van holds below its minimum */
export const lowVanParts = (van, mins) => Object.entries(mins).filter(([sku, min]) => (van?.[sku] || 0) < min).map(([sku, min]) => ({ sku, have: van?.[sku] || 0, min }));
