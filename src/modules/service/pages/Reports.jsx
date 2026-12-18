// Service reports: SLA and first-time-fix per technician, revenue by cover, warranty cost.
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useMasterData } from '../../../platform/store';
import { sum } from '../../../ui/kitlib.js';
import { DataTable, Screen } from '../../../ui/modkit';
import { PageHeader } from '../../../ui/ui';
import { firstTimeFix, slaMet } from '../logic';
import { useSv } from '../store';

export default function Reports() {
  const { t } = useI18n();
  const md = useMasterData();
  const tickets = useSv((s) => s.tickets);
  const rows = useMemo(() => {
    const ids = [...new Set(tickets.filter((x) => x.tech).map((x) => x.tech))];
    return ids.map((id) => { const mine = tickets.filter((x) => x.tech === id); return { id, jobs: mine.length, ftf: firstTimeFix(mine), sla: slaMet(mine), hours: sum(mine, (x) => x.hours || 0) }; });
  }, [tickets]);
  const cover = ['warranty', 'amc', 'chargeable'].map((k) => { const mine = tickets.filter((x) => x.cover === k && x.price); return { k, n: mine.length, billed: sum(mine, (x) => x.price.net), waived: sum(mine, (x) => x.price.waived) }; });
  const money = (n) => fmtMoney(n, md.business.currency);
  return (
    <Screen>
      <PageHeader eyebrow={t('service.name')} title={t('service.rep.title')} subtitle={t('service.rep.subtitle')} />
      <div className="mt-5"><DataTable exportName="service-techs.csv" rows={rows} columns={[{ key: 'id', label: t('service.field.tech'), get: (r) => personById(r.id)?.name }, { key: 'jobs', label: t('service.field.jobs'), right: true }, { key: 'ftf', label: t('service.dash.ftf'), right: true, render: (r) => (r.ftf == null ? '—' : `${r.ftf}%`) }, { key: 'sla', label: t('service.dash.sla'), right: true, render: (r) => (r.sla == null ? '—' : `${r.sla}%`) }, { key: 'hours', label: t('service.tk.hours'), right: true }]} /></div>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('service.rep.byCover')}</p>
      <DataTable exportName="service-cover.csv" rows={cover} rowKey={(r) => r.k} columns={[{ key: 'k', label: t('service.col.cover'), get: (r) => t(`service.cover.${r.k}`) }, { key: 'n', label: t('service.rep.visits'), right: true }, { key: 'billed', label: t('service.rep.billed'), right: true, render: (r) => money(r.billed) }, { key: 'waived', label: t('service.rep.waived'), right: true, render: (r) => money(r.waived) }]} />
    </Screen>
  );
}
