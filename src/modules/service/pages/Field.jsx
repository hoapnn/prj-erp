// Technicians and their van stock: who is where, what the van carries, restock below the minimum.
import { PackagePlus } from 'lucide-react';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { DataTable, Screen } from '../../../ui/modkit';
import { Btn, PageHeader, Pill } from '../../../ui/ui';
import { lowVanParts } from '../logic';
import { OPEN, useSv, useSvActions } from '../store';

export default function Field() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useSvActions();
  const techs = useSv((s) => s.techs);
  const vans = useSv((s) => s.vans);
  const vanMin = useSv((s) => s.vanMin);
  const parts = useSv((s) => s.parts);
  const tickets = useSv((s) => s.tickets);
  const can = access.can('service', 'field', 'edit');
  return (
    <Screen>
      <PageHeader eyebrow={t('service.name')} title={t('service.field.title')} subtitle={t('service.field.subtitle')} />
      <div className="mt-5">
        <DataTable exportName="technicians.csv" rows={techs} columns={[
          { key: 'name', label: t('service.field.tech'), get: (x) => personById(x.id)?.name }, { key: 'skills', label: t('service.col.skill'), get: (x) => x.skills.join(', ') },
          { key: 'status', label: t('service.col.status'), render: (x) => <Pill tone={x.status === 'available' ? 'green' : x.status === 'busy' ? 'amber' : 'grey'}>{t(`service.tech.${x.status}`)}</Pill> },
          { key: 'jobs', label: t('service.field.jobs'), right: true, get: (x) => tickets.filter((k) => k.tech === x.id && OPEN.includes(k.status)).length },
          ...parts.map((p) => ({ key: p.sku, label: p.sku, right: true, get: (x) => vans[x.id]?.[p.sku] || 0, render: (x) => { const n = vans[x.id]?.[p.sku] || 0; return <span className={n < vanMin[p.sku] ? 'font-semibold text-red-600' : ''}>{n}</span>; } })),
          { key: 'restock', label: '', hide: true, render: (x) => can && lowVanParts(vans[x.id], vanMin).length > 0 ? <Btn variant="soft" icon={PackagePlus} onClick={() => act.replenish(x.id)}>{t('service.field.restock')}</Btn> : null },
        ]} />
      </div>
      <p className="mt-3 text-[12.5px] text-ink-3">{t('service.field.note')}</p>
    </Screen>
  );
}
