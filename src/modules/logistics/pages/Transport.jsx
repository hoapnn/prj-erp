// Transport: shipments, load planning on vehicles (own fleet or 3PL), route order, dispatch and e-POD.
import { Route } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { Btn, Modal, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { otif } from '../logic';
import { SH_STATUS, useLg, useLgActions } from '../store';

export default function Transport() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useLgActions();
  const shipments = useLg((s) => s.shipments);
  const trips = useLg((s) => s.trips);
  const vehicles = useLg((s) => s.vehicles);
  const [pod, setPod] = useState(null);
  const [by, setBy] = useState('');
  const [complete, setComplete] = useState(true);
  const [msg, setMsg] = useState('');
  const can = access.can('logistics', 'transport', 'edit');
  const veh = (id) => vehicles.find((v) => v.id === id);
  const o = otif(shipments);
  return (
    <Screen>
      <PageHeader eyebrow={t('logistics.name')} title={t('logistics.tms.title')} subtitle={t('logistics.tms.subtitle')} actions={can && <Btn icon={Route} onClick={() => { const r = act.planTrips(); setMsg(t('logistics.tms.planned', r)); }}>{t('logistics.tms.plan')}</Btn>} />
      {msg && <p className="mt-3 text-[13px] text-ink-3" role="status">{msg}</p>}
      <p className="mb-2 mt-5 text-[13px] font-bold text-ink">{t('logistics.tms.trips')}</p>
      <DataTable rows={trips} empty={t('logistics.tms.noTrips')} columns={[
        { key: 'number', label: t('logistics.col.number') }, { key: 'v', label: t('logistics.tms.vehicle'), get: (x) => veh(x.vehicle)?.plate, render: (x) => <>{veh(x.vehicle)?.plate} {veh(x.vehicle)?.carrier === '3pl' && <Pill>3PL</Pill>}</> },
        { key: 'd', label: t('logistics.tms.driver'), get: (x) => personById(veh(x.vehicle)?.driver)?.name || '—' }, { key: 'stops', label: t('logistics.tms.stops'), right: true, get: (x) => x.shipments.length },
        { key: 'kg', label: 'kg', right: true }, { key: 'km', label: 'km', right: true },
        { key: 'status', label: t('logistics.col.status'), render: (x) => (x.status === 'planned' && can ? <Btn variant="soft" onClick={() => act.dispatch(x.id)}>{t('logistics.tms.dispatch')}</Btn> : <Pill tone={x.status === 'done' ? 'green' : 'violet'}>{t(`logistics.trip.${x.status}`)}</Pill>) },
      ]} />
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('logistics.tms.shipments')}{o != null && <span className="ml-2 font-normal text-ink-3">OTIF {o}%</span>}</p>
      <DataTable exportName="shipments.csv" rows={shipments} onRow={(s) => can && s.status === 'on_route' && (setPod(s), setBy(''), setComplete(true))} columns={[
        { key: 'number', label: t('logistics.col.number') }, { key: 'customer', label: t('logistics.col.customer') }, { key: 'kg', label: 'kg', right: true }, { key: 'm3', label: 'm³', right: true },
        { key: 'promised', label: t('logistics.col.promised'), render: (s) => s.promised.replace('T', ' ') },
        { key: 'status', label: t('logistics.col.status'), render: (s) => <Status map={SH_STATUS} value={s.status} /> }, { key: 'pod', label: 'e-POD', get: (s) => s.pod?.by || '', render: (s) => s.pod?.by || '—' },
      ]} />
      <Modal open={!!pod} onClose={() => setPod(null)} width={460} title={`${t('logistics.tms.pod')} · ${pod?.number}`} subtitle={pod?.customer}
        footer={<div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => (act.deliver(pod.id, { failed: true }), setPod(null))}>{t('logistics.tms.fail')}</Btn><Btn disabled={!by.trim()} onClick={() => (act.deliver(pod.id, { receivedBy: by, complete }), setPod(null))}>{t('logistics.tms.confirm')}</Btn></div>}>
        <div className="grid gap-3">
          <input className={inputCls} value={by} onChange={(e) => setBy(e.target.value)} placeholder={t('logistics.tms.receiver')} aria-label={t('logistics.tms.receiver')} />
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} />{t('logistics.tms.complete')}</label>
        </div>
      </Modal>
    </Screen>
  );
}
