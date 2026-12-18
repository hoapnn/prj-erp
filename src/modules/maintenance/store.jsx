// Maintenance & IoT store (per organization, vvs-maintenance-v1:<tenant>): equipment, sensors with their readings and
// threshold rules, work orders (preventive and corrective), PM plans and spare parts. A reading that breaks a rule
// opens a corrective order by itself.
import { useMemo } from 'react';
import { demoNow } from '../../platform/clock';
import { publish } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { createModStore } from '../../ui/modkit';
import { nextNumber, uid } from '../../ui/kitlib.js';
import { pmDue, triggered } from './logic';
import { seedMaintenance } from './data/seed';

export const mt = createModStore('maintenance', seedMaintenance);
export const MaintenanceProvider = mt.Provider;
export const useMt = mt.useMod;

export const WO_STATUS = { open: ['maintenance.wo.open', 'amber'], assigned: ['maintenance.wo.assigned', 'blue'], in_progress: ['maintenance.wo.in_progress', 'violet'], done: ['maintenance.wo.done', 'green'], closed: ['maintenance.wo.closed', 'grey'], cancelled: ['maintenance.wo.cancelled', 'grey'] };
export const PRIORITY = { high: ['maintenance.priority.high', 'red'], medium: ['maintenance.priority.medium', 'amber'], low: ['maintenance.priority.low', 'grey'] };
export const OPEN = ['open', 'assigned', 'in_progress'];
export const CAUSES = ['wear', 'lubrication', 'electrical', 'operator', 'software', 'other'];
export const stamp = () => `${TODAY_ISO}T${new Date(demoNow()).toTimeString().slice(0, 5)}`;

export function useMtActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const { toast } = useUi();
  const notes = useNotifications('maintenance');
  const store = mt.useStoreApi();
  return useMemo(() => {
    const st = () => store.getState();
    const newWo = (p) => {
      const s = st();
      const row = { id: uid('w'), number: nextNumber(s.workOrders, 'WO-'), status: 'open', priority: 'medium', reportedAt: stamp(), startedAt: null, doneAt: null, downMin: 0, laborHours: 0, parts: [], tech: null, source: 'manual', cause: '', notes: '', plan: null, type: 'cm', ...p };
      s.upsert('workOrders', row);
      publish('maintenance.workorder.opened', { tenantId, number: row.number, asset: row.asset, type: row.type, source: row.source });
      return row;
    };
    const self = {
      saveEquipment: (e) => st().upsert('equipment', { ...e, id: e.id || uid('eq-') }),
      saveRule: (r) => st().upsert('rules', { ...r, id: r.id || uid('rl'), active: r.active !== false }),
      toggleRule: (id, active) => st().patch('rules', id, { active }),
      savePlan: (p) => st().upsert('pmPlans', { ...p, id: p.id || uid('pm-') }),
      saveDevice: (d) => st().upsert('devices', { ...d, id: d.id || uid('dv'), status: d.status || 'online', lastSeen: stamp() }),
      /** QR scan on a machine: report a breakdown */
      report: (asset, title, by, priority = 'high') => newWo({ asset, title, priority, source: 'qr', notes: by || '' }),
      saveOrder: (p) => newWo(p),
      /** one new sensor reading; rules decide whether it opens a corrective order */
      ingest: (asset, metric, value) => {
        const s = st();
        const key = `${asset}|${metric}`;
        s.put({ series: { ...s.series, [key]: [...(s.series[key] || []), Number(value)].slice(-48) }, devices: s.devices.map((d) => (d.asset === asset && d.metric === metric ? { ...d, status: 'online', lastSeen: stamp() } : d)) });
        const openKeys = new Set(s.workOrders.filter((w) => OPEN.includes(w.status) && w.rule).map((w) => `${w.asset}|${w.rule}`));
        const hits = triggered({ rules: s.rules, asset, metric, value: Number(value), openKeys });
        const eq = s.equipment.find((e) => e.id === asset);
        const out = [];
        for (const r of hits) {
          const w = newWo({ asset, type: 'cm', priority: r.severity === 'high' ? 'high' : 'medium', source: 'iot', rule: r.id, title: `${metric} ${r.op} ${r.value} ${r.unit || ''} on ${eq?.name || asset} (${value})`, cause: '' });
          s.put({ alerts: [{ id: uid('al'), at: stamp(), asset, metric, value: Number(value), rule: r.id, wo: w.id }, ...st().alerts].slice(0, 50) });
          notes.add({ kind: 'alert', title: `${eq?.name}: ${metric} ${value} ${r.unit || ''} breaks the limit (${r.op} ${r.value}). ${w.number} opened`, page: 'maintenance-workorders', params: { wo: w.id } });
          out.push(w);
        }
        return out;
      },
      /** preventive orders for every plan that is due soon or overdue and has none open */
      generatePm: () => {
        const s = st();
        let n = 0;
        for (const p of s.pmPlans) {
          const eq = s.equipment.find((e) => e.id === p.asset);
          const d = pmDue(p, eq, TODAY_ISO);
          if (!['soon', 'overdue'].includes(d.status) || st().workOrders.some((w) => w.plan === p.id && OPEN.includes(w.status))) continue;
          newWo({ asset: p.asset, type: 'pm', title: p.title, plan: p.id, source: 'schedule', priority: d.status === 'overdue' ? 'high' : 'medium', due: d.due });
          st().put({ parts: st().parts.map((x) => { const r = (p.parts || []).find((y) => y.partId === x.id); return r ? { ...x, reserved: x.reserved + r.qty } : x; }) });
          n++;
        }
        toast(`${n} PM`);
        return n;
      },
      assign: (id, tech) => st().patch('workOrders', id, { tech, status: 'assigned' }),
      start: (id) => st().patch('workOrders', id, { status: 'in_progress', startedAt: stamp() }),
      complete: (id, { downMin, laborHours, cause, notes: text, parts: used }) => {
        const s = st();
        const w = s.workOrders.find((x) => x.id === id);
        const plan = s.pmPlans.find((p) => p.id === w.plan);
        const reserved = new Map((plan?.parts || []).map((p) => [p.partId, p.qty]));
        const parts = (used || []).filter((u) => Number(u.qty) > 0).map((u) => ({ partId: u.partId, qty: Number(u.qty), cost: s.parts.find((x) => x.id === u.partId)?.cost || 0 }));
        s.put({
          parts: s.parts.map((x) => { const u = parts.find((y) => y.partId === x.id); const r = w.type === 'pm' && w.status !== 'done' ? reserved.get(x.id) || 0 : 0; return u || r ? { ...x, stock: x.stock - (u?.qty || 0), reserved: Math.max(0, x.reserved - r) } : x; }),
          workOrders: s.workOrders.map((x) => (x.id === id ? { ...x, status: 'done', doneAt: stamp(), downMin: Number(downMin) || 0, laborHours: Number(laborHours) || 0, cause: cause || x.cause, notes: text || x.notes, parts } : x)),
          pmPlans: s.pmPlans.map((p) => (p.id === w.plan ? { ...p, lastDone: TODAY_ISO, lastHours: s.equipment.find((e) => e.id === w.asset)?.meterHours || 0 } : p)),
        });
        publish('maintenance.workorder.done', { tenantId, number: w.number, asset: w.asset, downMin: Number(downMin) || 0 });
      },
      close: (id) => st().patch('workOrders', id, { status: 'closed' }),
      cancel: (id) => st().patch('workOrders', id, { status: 'cancelled' }),
    };
    return self;
  }, [store, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}
