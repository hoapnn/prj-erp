// Maintenance overview: open orders, PM coming due, active alerts, MTBF / MTTR and availability.
import { Activity, AlarmClock, CalendarClock, Siren, Wrench } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, addDays, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { sum } from '../../../ui/kitlib.js';
import Kpi from '../../../ui/Kpi';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { PageHeader, Pill } from '../../../ui/ui';
import { pmDue, reliability } from '../logic';
import { OPEN, PRIORITY, WO_STATUS, useMt } from '../store';

/** MTBF, MTTR and availability across the equipment over the last 90 days */
export function fleetReliability(equipment, workOrders) {
  const since = addDays(TODAY_ISO, -90);
  const failures = workOrders.filter((w) => w.type === 'cm' && w.doneAt && w.reportedAt.slice(0, 10) >= since && w.downMin > 0);
  const hours = sum(equipment, (e) => e.runHoursPerDay * 90);
  return reliability({ failures, operatingHours: hours });
}

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const equipment = useMt((s) => s.equipment);
  const wos = useMt((s) => s.workOrders);
  const plans = useMt((s) => s.pmPlans);
  const alerts = useMt((s) => s.alerts);
  const open = wos.filter((w) => OPEN.includes(w.status));
  const due = useMemo(() => plans.map((p) => ({ p, d: pmDue(p, equipment.find((e) => e.id === p.asset), TODAY_ISO) })).filter((x) => ['soon', 'overdue'].includes(x.d.status)), [plans, equipment]);
  const r = useMemo(() => fleetReliability(equipment, wos), [equipment, wos]);
  const nm = (id) => equipment.find((e) => e.id === id)?.name;
  return (
    <Screen>
      <PageHeader eyebrow={t('maintenance.name')} title={t('maintenance.dash.title')} subtitle={t('maintenance.dash.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Wrench} label={t('maintenance.dash.open')} value={open.length} />
        <Kpi icon={CalendarClock} label={t('maintenance.dash.pmDue')} value={due.length} down={due.some((x) => x.d.status === 'overdue')} />
        <Kpi icon={Siren} label={t('maintenance.dash.alerts')} value={alerts.filter((a) => wos.find((w) => w.id === a.wo && OPEN.includes(w.status))).length} />
        <Kpi icon={Activity} label="MTBF" value={r.mtbf ?? '—'} unit="h" />
        <Kpi icon={AlarmClock} label="MTTR" value={r.mttr ?? '—'} unit={`h · ${r.availability ?? '—'}%`} />
      </div>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('maintenance.dash.openOrders')}</p>
      <DataTable rows={open} empty={t('maintenance.dash.none')} onRow={() => onNavigate('maintenance-workorders')} columns={[{ key: 'number', label: t('maintenance.col.number') }, { key: 'asset', label: t('maintenance.col.asset'), get: (w) => nm(w.asset) }, { key: 'title', label: t('maintenance.col.title') }, { key: 'type', label: t('maintenance.col.type'), render: (w) => <Pill tone={w.type === 'pm' ? 'blue' : 'amber'}>{w.type.toUpperCase()}</Pill> }, { key: 'priority', label: t('maintenance.col.priority'), render: (w) => <Status map={PRIORITY} value={w.priority} /> }, { key: 'status', label: t('maintenance.col.status'), render: (w) => <Status map={WO_STATUS} value={w.status} /> }]} />
      {due.length > 0 && (
        <>
          <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('maintenance.dash.pmList')}</p>
          <DataTable rows={due} rowKey={(x) => x.p.id} onRow={() => onNavigate('maintenance-pm')} columns={[{ key: 'a', label: t('maintenance.col.asset'), get: (x) => nm(x.p.asset) }, { key: 't', label: t('maintenance.col.title'), get: (x) => x.p.title }, { key: 'd', label: t('maintenance.pm.due'), get: (x) => x.d.due, render: (x) => <span className={x.d.status === 'overdue' ? 'font-semibold text-[#b4532a]' : ''}>{fmtShort(x.d.due)}</span> }]} />
        </>
      )}
    </Screen>
  );
}
