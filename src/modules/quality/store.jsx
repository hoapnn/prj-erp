// Quality store (per organization, vvs-quality-v1:<tenant>): inspection plans, lots with their quality status,
// inspections (IQC / IPQC / OQC), SPC readings, NCRs and CAPAs. A background service puts goods received by
// Purchasing and finished by Production into quarantine and opens an inspection for them.
import { useMemo } from 'react';
import { demoNow } from '../../platform/clock';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useNotifications, useStore as usePlatform } from '../../platform/store';
import { createModStore } from '../../ui/modkit';
import { nextNumber, uid } from '../../ui/kitlib.js';
import { BLOCK_AFTER, aqlPlan, consecutiveRejects, judge, outOfSpec } from './logic';
import { seedQuality } from './data/seed';

export const qa = createModStore('quality', seedQuality);
export const QualityProvider = qa.Provider;
export const useQa = qa.useMod;

export const LOT_STATUS = { quarantine: ['quality.lot.quarantine', 'amber'], unrestricted: ['quality.lot.unrestricted', 'green'], blocked: ['quality.lot.blocked', 'red'] };
export const INSP_STATUS = { open: ['quality.insp.open', 'amber'], accepted: ['quality.insp.accepted', 'green'], rejected: ['quality.insp.rejected', 'red'] };
export const NCR_STATUS = { open: ['quality.ncrStatus.open', 'amber'], analysis: ['quality.ncrStatus.analysis', 'blue'], capa: ['quality.ncrStatus.capa', 'violet'], closed: ['quality.ncrStatus.closed', 'green'] };
export const CAPA_STATUS = { open: ['quality.capaStatus.open', 'amber'], in_progress: ['quality.capaStatus.in_progress', 'blue'], verify: ['quality.capaStatus.verify', 'violet'], closed: ['quality.capaStatus.closed', 'green'] };
export const TYPE_LABEL = { iqc: 'quality.type.iqc', ipqc: 'quality.type.ipqc', oqc: 'quality.type.oqc' };

/** Plan that applies to a lot's item: the first plan of the right type for it, else any plan of that type */
export const planFor = (plans, item, type) => plans.find((p) => p.item === item && p.type === type) || plans.find((p) => p.type === type) || null;

export function useQaActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const store = qa.useStoreApi();
  const notes = useNotifications('quality');
  return useMemo(() => {
    const st = () => store.getState();
    const self = {
      savePlan: (p) => st().upsert('plans', { ...p, id: p.id || uid('pl-') }),
      saveNcr: (n) => st().upsert('ncrs', { ...n, id: n.id || uid('n'), number: n.number || nextNumber(st().ncrs, 'NCR-'), opened: n.opened || TODAY_ISO, status: n.status || 'open', capa: n.capa || null }),
      patchNcr: (id, p) => st().patch('ncrs', id, p),
      setLot: (id, status) => st().patch('lots', id, { status }),
      /** record the sample's result: defects found plus readings out of tolerance decide accept or reject */
      finishInspection: (id, { defects, readings }) => {
        const s = st();
        const i = s.inspections.find((x) => x.id === id);
        const lot = s.lots.find((x) => x.id === i.lot);
        const plan = s.plans.find((x) => x.id === i.plan);
        const measurements = Object.entries(readings || {}).map(([char, values]) => ({ char, values }));
        const out = measurements.reduce((sum, m) => { const c = plan?.characteristics.find((x) => x.id === m.char); return sum + (c ? outOfSpec(m.values, c.lsl, c.usl) : 0); }, 0);
        const total = (Number(defects) || 0) + out;
        const result = judge({ ac: i.ac }, total);
        let ncr = null;
        if (result === 'rejected') {
          ncr = uid('n');
          s.upsert('ncrs', { id: ncr, number: nextNumber(s.ncrs, 'NCR-'), inspection: id, lot: lot?.lot, item: lot?.item, name: lot?.name, vendor: lot?.vendor || '', qty: lot?.qty || 0, defect: `${total} defective in a sample of ${i.sample} (accept up to ${i.ac})`, severity: total > i.re * 2 ? 'major' : 'minor', disposition: lot?.source === 'GRN' ? 'return' : 'rework', status: 'open', opened: TODAY_ISO, owner: null, capa: null });
        }
        s.patch('inspections', id, { defects: total, result, measurements, ncr, date: TODAY_ISO });
        if (lot) s.patch('lots', lot.id, { status: result === 'accepted' ? 'unrestricted' : 'blocked' });
        // spc readings of in-process plans feed the control charts
        for (const m of measurements) if (plan?.type === 'ipqc' && m.values.length) s.upsert('spc', { id: uid('sp'), plan: plan.id, char: m.char, date: TODAY_ISO, values: m.values });
        // too many rejected lots in a row: block the vendor
        if (lot?.vendor) {
          const mine = st().inspections.filter((x) => st().lots.find((l) => l.id === x.lot)?.vendor === lot.vendor);
          if (consecutiveRejects(mine) >= BLOCK_AFTER && !st().vendorBlocks.includes(lot.vendor)) {
            st().put({ vendorBlocks: [...st().vendorBlocks, lot.vendor] });
            notes.add({ kind: 'alert', title: `Vendor blocked: ${lot.vendor} (${BLOCK_AFTER} rejected lots in a row)`, page: 'quality-reports' });
            publish('quality.vendor.blocked', { tenantId, vendor: lot.vendor });
          }
        }
        publish('quality.inspection.done', { tenantId, lot: lot?.lot, item: lot?.item, result });
        return { result, ncr, total };
      },
      unblockVendor: (v) => st().put({ vendorBlocks: st().vendorBlocks.filter((x) => x !== v) }),
      saveCapa: (c) => {
        const row = { ...c, id: c.id || uid('c'), number: c.number || nextNumber(st().capas, 'CAPA-'), opened: c.opened || TODAY_ISO, status: c.status || 'open', actions: c.actions || [], whys: c.whys || [], effective: c.effective ?? null };
        st().upsert('capas', row);
        if (c.ncr) st().patch('ncrs', c.ncr, { capa: row.id, status: 'capa' });
        return row;
      },
      toggleAction: (capaId, actionId) => {
        const c = st().capas.find((x) => x.id === capaId);
        st().patch('capas', capaId, { actions: c.actions.map((a) => (a.id === actionId ? { ...a, done: !a.done } : a)) });
      },
      closeCapa: (capaId, effective) => {
        const c = st().capas.find((x) => x.id === capaId);
        st().patch('capas', capaId, { status: 'closed', effective });
        if (c?.ncr) st().patch('ncrs', c.ncr, { status: 'closed' });
      },
    };
    return self;
  }, [store, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Background: goods received and goods finished go to quarantine with an open inspection (once per receipt/order) */
export function QualityService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = qa.storeFor(tenantId);
  const mine = (e) => e.payload?.tenantId === tenantId;
  const open = (item, name, qty, source, vendor, ref, type) => {
    const s = useS.getState();
    if (s.handled.includes(ref)) return;
    const plan = planFor(s.plans, item, type);
    const lot = { id: uid('L-'), lot: ref, item, name, qty, source, vendor, date: TODAY_ISO, status: 'quarantine', exp: '' };
    const sample = plan ? aqlPlan(qty, plan.aql) : { sample: qty, ac: 0, re: 1 };
    s.put({ handled: [...s.handled, ref].slice(-300), lots: [lot, ...s.lots], inspections: [{ id: uid('qi'), number: nextNumber(s.inspections, 'QI-'), plan: plan?.id || null, lot: lot.id, date: TODAY_ISO, defects: null, result: 'open', inspector: null, measurements: [], lotSize: qty, sample: sample.sample, ac: sample.ac, re: sample.re }, ...s.inspections] });
    publish('quality.lot.quarantined', { tenantId, lot: ref, item });
  };
  useEvent('inventory.catalog.snapshot', (e) => mine(e) && useS.getState().put({ names: Object.fromEntries((e.payload.items || []).map((i) => [i.id, { code: i.code, name: i.name }])) }));
  useEvent('procurement.receipt.posted', (e) => {
    if (!mine(e)) return;
    const r = e.payload.receipt;
    const names = useS.getState().names;
    for (const l of r.lines) {
      const n = names[l.item];
      open(n?.code || l.item, n?.name || l.item, l.qty, 'GRN', r.vendorName, `${r.poNumber}-${n?.code || l.item}`, 'iqc');
    }
  });
  useEvent('production.mo.completed', (e) => mine(e) && open(e.payload.sku, e.payload.name, e.payload.qty, 'MO', '', `${e.payload.number}-${e.payload.sku}`, 'oqc'));
  useEvent('platform.reset', () => useS.getState().reset());
  return null;
}
