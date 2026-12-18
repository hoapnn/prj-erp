// Portal overview: organizations by status, monthly recurring revenue, seats, overdue invoices, trials ending,
// requests waiting, recent billing job runs.
import { AlarmClock, Armchair, Building2, CircleDollarSign, Inbox, ReceiptText } from 'lucide-react';
import { useMemo } from 'react';
import { balanceOf, daysOverdue, invStatus, portfolio, quote, requestLabelOf, subOf } from '../logic';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useVvs } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, PageHeader, Reveal } from '../../../ui/ui';
import { InvStatus, TenantStatus, emptyCls, useNames, vnd, vndShort } from '../components/parts';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const { vvs, tenants, data } = useVvs();
  const names = useNames();
  const m = useMemo(() => {
    const p = portfolio(vvs, tenants, data);
    const customers = tenants.filter((x) => x.id !== 'vvs');
    const overdue = vvs.invoices.filter((i) => invStatus(i, vvs.asOf) === 'overdue').sort((a, b) => a.due.localeCompare(b.due));
    const byTenant = customers.map((x) => ({ x, mrr: quote(vvs, subOf(vvs, x.id), data[x.id].modules).mrr })).sort((a, b) => b.mrr - a.mrr);
    return { p, customers, overdue, byTenant, pending: vvs.requests.filter((r) => r.status === 'pending'), reported: vvs.invoices.filter((i) => i.status === 'issued' && i.reported) };
  }, [vvs, tenants, data]);
  const count = (s) => m.customers.filter((x) => x.status === s).length;
  const maxMrr = Math.max(1, ...m.byTenant.map((r) => r.mrr));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('portal.eyebrow')}
        title={t('portal.dash.title')}
        subtitle={t('portal.dash.subtitle', { count: m.customers.length, date: fmtDay(vvs.asOf) })}
        actions={<Btn variant="soft" icon={ReceiptText} onClick={() => onNavigate('portal-invoices')}>{t('portal.nav.invoices')}</Btn>}
      />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Building2} label={t('portal.dash.orgs')} value={m.customers.length} unit={t('portal.dash.orgsUnit', { active: count('active'), trial: count('trial'), suspended: count('suspended') })} />
        <Kpi icon={CircleDollarSign} label={t('portal.dash.mrr')} value={vndShort(m.p.mrr)} unit={t('portal.dash.arr', { arr: vndShort(m.p.arr) })} />
        <Kpi icon={Armchair} label={t('portal.dash.seats')} value={`${m.p.used}/${m.p.seats}`} unit={t('portal.dash.seatsUnit')} />
        <Kpi icon={AlarmClock} label={t('portal.dash.overdue')} value={vndShort(m.p.overdue)} unit={t('portal.dash.overdueUnit', { count: m.p.overdueCount })} down={m.p.overdueCount > 0} />
      </Reveal>

      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('portal.dash.overdueTitle')} subtitle={t('portal.dash.overdueSub', { days: vvs.settings.suspendAfter })} right={<Btn variant="soft" onClick={() => onNavigate('portal-invoices', { tab: 'overdue' })}>{t('portal.dash.all')}</Btn>} />
          {m.overdue.length === 0 ? <p className={emptyCls}>{t('portal.dash.noOverdue')}</p> : (
            <ul className="divide-y divide-black/[.05]" data-card="overdue">
              {m.overdue.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => onNavigate('portal-invoices', { invoice: i.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{i.number} · {names.tenantName(i.tenantId)}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">{t('portal.inv.daysLate', { count: daysOverdue(i, vvs.asOf) })} · {t('portal.dash.reminders', { count: vvs.dunning.filter((d) => d.invoiceId === i.id).length })}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[13px] font-bold tabular-nums text-[#c83e3e]">{vnd(balanceOf(vvs, i))}</span>
                      <InvStatus status="overdue" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('portal.dash.todo')} subtitle={t('portal.dash.todoSub')} right={<Btn variant="soft" icon={Inbox} onClick={() => onNavigate('portal-subscriptions')}>{t('portal.nav.subscriptions')}</Btn>} />
          {m.pending.length + m.reported.length + m.p.trialsEnding.length === 0 ? <p className={emptyCls}>{t('portal.dash.nothing')}</p> : (
            <ul className="divide-y divide-black/[.05]" data-card="todo">
              {m.reported.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => onNavigate('portal-invoices', { invoice: i.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{t('portal.dash.reported', { number: i.number })}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">{names.tenantName(i.tenantId)} · {i.reported.ref || '—'}</span>
                    </span>
                    <span className="shrink-0 text-[12px] font-semibold text-brand-700">{t('portal.dash.match')}</span>
                  </button>
                </li>
              ))}
              {m.pending.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => onNavigate('portal-subscriptions', { tab: 'requests' })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{requestLabelOf(r, t)}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">{names.tenantName(r.tenantId)} · {names.person(r.by, r.tenantId)} · {fmtDay(r.at)}</span>
                    </span>
                    <span className="shrink-0 text-[12px] font-semibold text-brand-700">{t('portal.dash.decide')}</span>
                  </button>
                </li>
              ))}
              {m.p.trialsEnding.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => onNavigate('portal-tenant', { tenant: s.tenantId })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{t('portal.dash.trial', { name: names.tenantName(s.tenantId) })}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">{fmtDay(s.trialEnds)} · {t('portal.dash.inDays', { count: dayDiff(s.trialEnds, vvs.asOf) })}</span>
                    </span>
                    <TenantStatus status="trial" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>

      <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card className="p-5">
          <CardTitle title={t('portal.dash.byOrg')} subtitle={t('portal.dash.byOrgSub')} />
          <div className="mt-2 space-y-3" data-card="mrr">
            {m.byTenant.map(({ x, mrr }) => <MeterRow key={x.id} label={x.name} value={mrr} max={maxMrr} right={mrr ? vndShort(mrr) : t(`portal.subStatus.${subOf(vvs, x.id)?.status || 'internal'}`)} />)}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('portal.dash.jobs')} subtitle={t('portal.dash.jobsSub')} right={<Btn variant="soft" onClick={() => onNavigate('portal-system')}>{t('portal.nav.system')}</Btn>} />
          {vvs.jobs.length === 0 ? <p className={emptyCls}>{t('portal.dash.noJobs')}</p> : (
            <ul className="divide-y divide-black/[.05] text-[12.5px]" data-card="jobs">
              {vvs.jobs.slice(0, 5).map((j) => (
                <li key={j.id} className="py-2">
                  <p className="font-semibold text-ink">{t('portal.dash.jobRun', { date: fmtDay(j.asOf), count: j.lines.length })}</p>
                  <p className="truncate text-[11.5px] text-ink-4">{j.lines.join(' · ')}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>
    </div>
  );
}
