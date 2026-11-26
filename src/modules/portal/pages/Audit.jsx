// Operations audit: everything Vạn Vật Số staff did (support sessions included), the billing jobs, and tenants
// paying or asking for changes. Kept 24 months online (DB plan 5.3); exported as CSV.
import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { useI18n } from '../../../platform/i18n';
import { useVvs } from '../../../platform/store';
import { Avatar, Btn, Card, PageHeader, Reveal, cx } from '../../../ui/ui';
import { Tabs, Tag, download, useNames } from '../components/parts';

const GROUPS = { tenants: ['tenant.', 'licence.'], billing: ['invoice.', 'payment.', 'subscription.', 'price.', 'plan.', 'coupon.', 'billing.', 'request.'], staff: ['staff.'] };

export default function Audit() {
  const { t } = useI18n();
  const { vvs, access } = useVvs();
  const names = useNames();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const n = stripAccents(q.trim()).toLowerCase();
  const rows = useMemo(() => vvs.audit.filter((e) => (tab === 'all' || (tab === 'system' ? e.actor === 'system' : GROUPS[tab].some((g) => e.action.startsWith(g)))) && (!n || stripAccents(`${e.action} ${e.target} ${e.meta} ${names.person(e.actor)} ${names.tenantName(e.target)}`).toLowerCase().includes(n))), [vvs.audit, tab, n, names]);
  const csv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['at', 'actor', 'tenant', 'action', 'target', 'detail'].join(','), ...rows.map((e) => [e.at, names.person(e.actor), e.tenant || 'vvs', e.action, e.target, e.meta].map(esc).join(','))];
    download(`vvs-ops-audit-${vvs.asOf}.csv`, lines.join('\n'), 'text/csv');
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('portal.eyebrow')} title={t('portal.audit.title')} subtitle={t('portal.audit.subtitle')} actions={access.can('portal', 'audit', 'export') && <Btn variant="soft" icon={Download} onClick={csv}>{t('portal.audit.export')}</Btn>} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onChange={setTab} options={['all', 'tenants', 'billing', 'staff', 'system'].map((k) => ({ value: k, label: t(`portal.audit.tab.${k}`) }))} />
        <div className="relative w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('portal.audit.find')} aria-label={t('portal.audit.find')} className="h-9 w-full rounded-full bg-white pl-9 pr-3 text-[12.5px] shadow-chip outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="p-3 sm:p-4">
          <ul className="divide-y divide-black/[.05]" data-list="ops-audit">
            {rows.map((e) => (
              <li key={e.id} className="flex items-start gap-3 py-2.5">
                {e.actor === 'system' ? <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-soft text-[10px] font-bold text-ink-3">SYS</span> : <Avatar name={names.person(e.actor)} size={32} />}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                    <b className="text-ink">{names.person(e.actor)}</b>
                    <Tag tone={e.action.startsWith('tenant.operate') ? 'amber' : e.action.includes('suspend') ? 'red' : 'grey'}>{e.action}</Tag>
                    <span className="truncate text-ink-2">{names.tenantName(e.target)}</span>
                  </span>
                  {e.meta && <span className={cx('block truncate text-[11.5px] text-ink-4')}>{e.meta}</span>}
                </span>
                <span className="shrink-0 text-[11.5px] tabular-nums text-ink-4">{e.at}</span>
              </li>
            ))}
            {rows.length === 0 && <li className="p-6 text-center text-[12.5px] text-ink-4">{t('portal.audit.none')}</li>}
          </ul>
          <p className="mt-2 text-[11.5px] text-ink-4">{t('portal.audit.retention')}</p>
        </Card>
      </Reveal>
    </div>
  );
}
