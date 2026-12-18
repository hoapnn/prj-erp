// Service overview: open tickets, SLA risk, first-time-fix, SLA met, AMC renewals coming up.
import { CalendarClock, CheckCheck, Siren, Ticket, Wrench } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import Kpi from '../../../ui/Kpi';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { PageHeader, Pill } from '../../../ui/ui';
import { escalation, firstTimeFix, renewals, slaMet } from '../logic';
import { COVER, OPEN, PRIO, STATUS, nowIso, useSv } from '../store';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const tickets = useSv((s) => s.tickets);
  const contracts = useSv((s) => s.contracts);
  const units = useSv((s) => s.units);
  const now = nowIso();
  const open = useMemo(() => tickets.filter((x) => OPEN.includes(x.status)), [tickets]);
  const risk = open.filter((x) => escalation(x, now) > 0);
  const ren = renewals(contracts, TODAY_ISO);
  const ftf = firstTimeFix(tickets);
  const met = slaMet(tickets);
  const serial = (id) => units.find((u) => u.id === id)?.serial;
  return (
    <Screen>
      <PageHeader eyebrow={t('service.name')} title={t('service.dash.title')} subtitle={t('service.dash.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Ticket} label={t('service.dash.open')} value={open.length} />
        <Kpi icon={Siren} label={t('service.dash.risk')} value={risk.length} down={risk.length > 0} />
        <Kpi icon={Wrench} label={t('service.dash.ftf')} value={ftf ?? '—'} unit="%" />
        <Kpi icon={CheckCheck} label={t('service.dash.sla')} value={met ?? '—'} unit="%" />
        <Kpi icon={CalendarClock} label={t('service.dash.renew')} value={ren.length} />
      </div>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('service.dash.queue')}</p>
      <DataTable rows={open} empty={t('service.dash.none')} onRow={() => onNavigate('service-tickets')} columns={[
        { key: 'number', label: t('service.col.number') }, { key: 'serial', label: t('service.col.serial'), get: (x) => serial(x.unit) }, { key: 'title', label: t('service.col.title') },
        { key: 'priority', label: t('service.col.priority'), render: (x) => <Status map={PRIO} value={x.priority} /> }, { key: 'cover', label: t('service.col.cover'), render: (x) => <Status map={COVER} value={x.cover} /> },
        { key: 'dueAt', label: t('service.col.due'), get: (x) => x.dueAt, render: (x) => { const e = escalation(x, now); return <span className={e === 2 ? 'font-semibold text-red-700' : e === 1 ? 'font-semibold text-amber-700' : ''}>{fmtShort(x.dueAt.slice(0, 10))} {x.dueAt.slice(11, 16)}{e === 2 ? ` · ${t('service.sla.breached')}` : e === 1 ? ` · ${t('service.sla.at_risk')}` : ''}</span>; } },
        { key: 'status', label: t('service.col.status'), render: (x) => <Status map={STATUS} value={x.status} /> },
      ]} />
      {ren.length > 0 && <p className="mt-4 text-[12.5px] text-ink-3"><Pill tone="amber">AMC</Pill> {t('service.dash.renewNote', { n: ren.length })}</p>}
    </Screen>
  );
}
