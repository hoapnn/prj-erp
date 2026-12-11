// Organizations on the platform: status, plan, release channel, monthly amount, seats, what they owe.
import { Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { balanceOf, invStatus, openInvoices, quote, subOf } from '../logic';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useVvs } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Card, PageHeader, Reveal, cx } from '../../../ui/ui';
import '../messages.more';
import { NewTenantModal } from '../components/Modals';
import { ModuleChip, SubStatus, Tabs, Tag, TenantBadge, TenantStatus, tdCls, thCls, vndShort } from '../components/parts';

export default function Tenants({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const { vvs, tenants, data } = useVvs();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(params?.tab || 'all');
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (params?.add && access.can('portal', 'tenants', 'create')) setAdding(true);
  }, [params?.add]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(
    () =>
      tenants.map((x) => {
        const erp = data[x.id];
        const sub = subOf(vvs, x.id);
        const lic = erp.modules.filter((m) => m.licensed);
        const seats = lic.filter((m) => m.id !== 'admin').reduce((a, m) => a + (m.seats || 0), 0);
        const used = lic.filter((m) => m.id !== 'admin').reduce((a, m) => a + erp.users.filter((u) => u.status !== 'suspended' && u.access?.[m.id]).length, 0);
        const owed = openInvoices(vvs, x.id).reduce((s, i) => s + balanceOf(vvs, i), 0);
        const late = openInvoices(vvs, x.id).some((i) => invStatus(i, vvs.asOf) === 'overdue');
        return { x, sub, lic, seats, used, owed, late, mrr: sub ? quote(vvs, sub, erp.modules).mrr : 0 };
      }),
    [tenants, data, vvs],
  );
  const n = stripAccents(q.trim()).toLowerCase();
  const shown = rows.filter((r) => (tab === 'all' || r.x.status === tab) && (!n || stripAccents(`${r.x.name} ${r.x.domain}`).toLowerCase().includes(n)));
  const count = (s) => rows.filter((r) => r.x.status === s).length;
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('portal.eyebrow')}
        title={t('portal.tenants.title')}
        subtitle={t('portal.tenants.subtitle')}
        actions={
          <>
            {access.can('portal', 'reports', 'export') && <ExportBtn filename="organizations.csv" rows={shown} columns={[{ label: t('portal.reports.organization'), get: (r) => r.x.name }, { label: t('portal.reports.domain'), get: (r) => r.x.domain || '' }, { label: t('portal.reports.plan'), get: (r) => r.sub?.plan || '' }, { label: t('rk.col.status'), get: (r) => t(`portal.tenantStatus.${r.x.status}`) }, { label: t('portal.reports.mrr'), get: (r) => r.mrr }, { label: t('portal.reports.seats'), get: (r) => r.seats }, { label: t('portal.reports.owed'), get: (r) => r.owed }]} />}
            {access.can('portal', 'tenants', 'create') && <Btn icon={Plus} onClick={() => setAdding(true)}>{t('portal.tenants.new')}</Btn>}
          </>
        }
      />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onChange={setTab} options={[{ value: 'all', label: t('portal.all'), count: rows.length }, ...['active', 'trial', 'suspended'].map((s) => ({ value: s, label: t(`portal.tenantStatus.${s}`), count: count(s) }))]} />
        <div className="relative w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('portal.tenants.find')} aria-label={t('portal.tenants.find')} className="h-9 w-full rounded-full bg-white pl-9 pr-3 text-[12.5px] shadow-chip outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="p-2 sm:p-3">
          {/* phones: one card per organization; wider screens: a table */}
          <ul className="divide-y divide-black/[.05] md:hidden" data-list="tenants-mobile">
            {shown.map((r) => (
              <li key={r.x.id}>
                <button type="button" onClick={() => onNavigate('portal-tenant', { tenant: r.x.id })} className="flex w-full items-center gap-3 px-2 py-3 text-left">
                  <TenantBadge size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{r.x.name}</span>
                    <span className="block truncate text-[11.5px] text-ink-4">{vvs.plans.find((p) => p.id === r.x.plan)?.name} · {r.used}/{r.seats} · {r.mrr ? `${vndShort(r.mrr)}/${t('portal.mo')}` : '—'}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <TenantStatus status={r.x.status} />
                    {r.owed > 0 && <span className={cx('text-[11.5px] font-semibold tabular-nums', r.late ? 'text-[#c83e3e]' : 'text-ink-3')}>{vndShort(r.owed)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[860px] text-left text-[12.5px]" data-list="tenants">
              <thead>
                <tr>
                  {['org', 'status', 'plan', 'modules', 'seats', 'mrr', 'owed', 'channel'].map((k) => <th key={k} className={thCls}>{t(`portal.tenants.col.${k}`)}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.x.id} onClick={() => onNavigate('portal-tenant', { tenant: r.x.id })} className="cursor-pointer border-t border-black/[.05] hover:bg-soft/70" data-tenant={r.x.id}>
                    <td className={tdCls}>
                      <span className="flex items-center gap-2.5">
                        <TenantBadge size={32} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink">{r.x.name}</span>
                          <span className="block truncate text-[11.5px] text-ink-4">{r.x.domain}</span>
                        </span>
                      </span>
                    </td>
                    <td className={tdCls}>
                      <span className="flex flex-col items-start gap-1">
                        <TenantStatus status={r.x.status} />
                        {r.sub ? r.sub.status !== r.x.status && <SubStatus status={r.sub.status} /> : <SubStatus status="internal" />}
                      </span>
                    </td>
                    <td className={tdCls}>{vvs.plans.find((p) => p.id === r.x.plan)?.name}{r.sub && <span className="block text-[11.5px] text-ink-4">{t(`portal.period.${r.sub.period}`)}</span>}</td>
                    <td className={tdCls}>
                      <span className="flex flex-wrap gap-1">{r.lic.map((m) => <ModuleChip key={m.id} id={m.id} />)}</span>
                    </td>
                    <td className={cx(tdCls, 'tabular-nums')}>{r.used}/{r.seats}</td>
                    <td className={cx(tdCls, 'font-semibold tabular-nums')}>{r.mrr ? vndShort(r.mrr) : '—'}</td>
                    <td className={cx(tdCls, 'tabular-nums', r.late ? 'font-semibold text-[#c83e3e]' : 'text-ink-3')}>{r.owed ? vndShort(r.owed) : '—'}</td>
                    <td className={tdCls}><Tag tone={r.x.channel === 'preview' ? 'amber' : r.x.channel === 'beta' ? 'blue' : 'grey'}>{t(`portal.channel.${r.x.channel || 'stable'}`)}</Tag></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && <p className="p-6 text-center text-[12.5px] text-ink-4">{t('portal.tenants.none')}</p>}
        </Card>
      </Reveal>
      <NewTenantModal
        open={adding}
        onClose={(id) => {
          setAdding(false);
          if (id) onNavigate('portal-tenant', { tenant: id });
        }}
      />
    </div>
  );
}
