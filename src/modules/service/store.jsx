// Field Service store (vvs-service-v1:<tenant>): installed base (serial numbers), AMC contracts, technicians, van stock and
// tickets. A ticket takes its cover (warranty / AMC / chargeable) and SLA due time when it opens; finishing a visit takes
// parts from the van and prices the visit. A chargeable visit publishes service.visit.billable for Finance.
import { useMemo } from 'react';
import { demoNow } from '../../platform/clock';
import { publish } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useNotifications, useStore as usePlatform } from '../../platform/store';
import { slaDue } from '../../platform/service/sla';
import { createModStore } from '../../ui/modkit';
import { nextNumber, uid } from '../../ui/kitlib.js';
import { bill, coverage, km } from './logic';
import { seedService } from './data/seed';

export const sv = createModStore('service', seedService);
export const ServiceProvider = sv.Provider;
export const useSv = sv.useMod;

export const STATUS = { open: ['service.st.open', 'amber'], assigned: ['service.st.assigned', 'blue'], on_site: ['service.st.on_site', 'violet'], done: ['service.st.done', 'green'], closed: ['service.st.closed', 'grey'], cancelled: ['service.st.cancelled', 'grey'] };
export const PRIO = { urgent: ['service.prio.urgent', 'red'], high: ['service.prio.high', 'amber'], normal: ['service.prio.normal', 'blue'], low: ['service.prio.low', 'grey'] };
export const COVER = { warranty: ['service.cover.warranty', 'green'], amc: ['service.cover.amc', 'blue'], chargeable: ['service.cover.chargeable', 'amber'] };
export const OPEN = ['open', 'assigned', 'on_site'];
export const SKILLS = ['gateway', 'tracker', 'network'];
export const nowIso = () => `${TODAY_ISO}T${new Date(demoNow()).toTimeString().slice(0, 5)}`;

export function useSvActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const notes = useNotifications('service');
  const store = sv.useStoreApi();
  return useMemo(() => {
    const st = () => store.getState();
    return {
      saveUnit: (u) => st().upsert('units', { ...u, id: u.id || uid('un') }),
      saveContract: (c) => st().upsert('contracts', { ...c, id: c.id || uid('am'), number: c.number || nextNumber(st().contracts, 'AMC-') }),
      saveTech: (t) => st().upsert('techs', t),
      /** opens a ticket: cover from the serial's warranty / AMC, due time from the priority */
      open: ({ unit, title, priority = 'normal', skill, part }) => {
        const s = st();
        const u = s.units.find((x) => x.id === unit);
        const cover = coverage(u, s.contracts, TODAY_ISO).kind;
        const openedAt = nowIso();
        const row = { id: uid('tk'), number: nextNumber(s.tickets, 'FS-'), unit, title, priority, skill, part: part || null, status: 'open', openedAt, dueAt: slaDue(openedAt, priority), cover, geo: u?.geo, tech: null, visits: 1, fixed: true, hours: 0, parts: [], resolvedAt: null, notes: '' };
        s.upsert('tickets', row);
        publish('service.ticket.opened', { tenantId, number: row.number, priority, cover });
        return row;
      },
      dispatch: (id, tech) => {
        st().patch('tickets', id, { tech, status: 'assigned' });
        st().patch('techs', tech, { status: 'busy' });
        notes.add({ kind: 'dispatch', title: `${st().tickets.find((t) => t.id === id)?.number} dispatched`, page: 'service-tickets', params: { ticket: id } });
      },
      arrive: (id) => st().patch('tickets', id, { status: 'on_site', arrivedAt: nowIso() }),
      /** visit finished: parts leave the van, the visit is priced, the customer signs */
      complete: (id, { hours, travelKm, used, fixed, signed, notes: text }) => {
        const s = st();
        const t = s.tickets.find((x) => x.id === id);
        const parts = (used || []).filter((u) => u.sku && Number(u.qty) > 0).map((u) => ({ sku: u.sku, qty: Number(u.qty), price: s.parts.find((p) => p.sku === u.sku)?.price || 0 }));
        const price = bill({ cover: t.cover, hours: Number(hours) || 0, rate: s.settings.rate, travelKm: Number(travelKm) || 0, kmRate: s.settings.kmRate, parts });
        const van = { ...(s.vans[t.tech] || {}) };
        for (const p of parts) van[p.sku] = Math.max(0, (van[p.sku] || 0) - p.qty);
        const resolvedAt = nowIso();
        s.put({
          vans: { ...s.vans, [t.tech]: van },
          tickets: s.tickets.map((x) => (x.id === id ? { ...x, status: 'done', resolvedAt: fixed === false ? null : resolvedAt, doneAt: resolvedAt, hours: Number(hours) || 0, travelKm: Number(travelKm) || 0, parts, price, fixed: fixed !== false, signed, notes: text } : x)),
          techs: s.techs.map((x) => (x.id === t.tech ? { ...x, status: 'available' } : x)),
        });
        if (fixed === false) st().patch('tickets', id, { status: 'open', tech: null, visits: (t.visits || 1) + 1 });
        if (price.total > 0 && fixed !== false) publish('service.visit.billable', {
          tenantId, ticket: t.number, ticketId: t.id, unit: t.unit, company: s.units.find((u) => u.id === t.unit)?.customer || '', currency: 'VND', owner: t.tech, net: price.net, vat: price.vat, total: price.total,
          lines: [['Labour', price.charged.labor], ['Travel', price.charged.travel], ['Parts', price.charged.parts]].filter(([, v]) => v > 0).map(([name, v], i) => ({ id: `l${i}`, name: `${name} · ${t.number}`, unit: 'visit', qty: 1, price: v, vat: '10' })),
        });
        return price;
      },
      close: (id) => st().patch('tickets', id, { status: 'closed' }),
      cancel: (id) => st().patch('tickets', id, { status: 'cancelled' }),
      /** top up a van to its minimum from the warehouse */
      replenish: (techId) => {
        const s = st();
        const van = { ...(s.vans[techId] || {}) };
        for (const [sku, min] of Object.entries(s.vanMin)) if ((van[sku] || 0) < min * 2) van[sku] = min * 2;
        s.put({ vans: { ...s.vans, [techId]: van } });
      },
      distance: (a, b) => km(a, b),
    };
  }, [store, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}
