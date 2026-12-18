// Invoices Vạn Vật Số sends its tenants: outstanding and overdue totals, filters by status, one-off invoices,
// the invoice drawer (payments, reminders, void).
import { AlarmClock, CircleDollarSign, FilePlus2, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { balanceOf, daysOverdue, invStatus, paidOf } from '../logic';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useVvs } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Card, PageHeader, Reveal, cx } from '../../../ui/ui';
import InvoiceDrawer from '../components/InvoiceDrawer';
import { InvoiceModal } from '../components/Modals';
import '../messages.more';
import { InvStatus, Tabs, tdCls, thCls, useNames, vnd, vndShort } from '../components/parts';

const TABS = ['all', 'draft', 'issued', 'overdue', 'paid', 'void'];

export default function Invoices({ onNavigate, params }) {
  const { t } = useI18n();
  const { vvs, access } = useVvs();
  const names = useNames();
  const [tab, setTab] = useState(params?.tab || 'all');
  const [open, setOpen] = useState(params?.invoice || null);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (params?.invoice) setOpen(params.invoice);
    if (params?.tab) setTab(params.tab);
  }, [params]);
  const list = useMemo(() => vvs.invoices.map((i) => ({ i, st: invStatus(i, vvs.asOf) })).sort((a, b) => (b.i.issueDate || '').localeCompare(a.i.issueDate || '') || String(b.i.number).localeCompare(String(a.i.number))), [vvs]);
  const shown = list.filter((r) => tab === 'all' || r.st === tab);
  const month = vvs.asOf.slice(0, 7);
  const sum = (f) => list.filter(f).reduce((s, r) => s + balanceOf(vvs, r.i), 0);
  const collected = vvs.payments.filter((p) => p.paidAt.slice(0, 7) === month).reduce((s, p) => s + p.amount, 0);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('portal.eyebrow')}
        title={t('portal.inv.title')}
        subtitle={t('portal.inv.subtitle', { days: vvs.settings.netDays })}
        actions={
          <>
            {access.can('portal', 'reports', 'export') && <ExportBtn filename="invoices.csv" rows={shown} columns={[{ label: '#', get: (r) => r.i.number }, { label: t('portal.reports.organization'), get: (r) => names.tenantName(r.i.tenantId) }, { label: t('portal.reports.issued'), get: (r) => r.i.issueDate }, { label: t('portal.reports.due'), get: (r) => r.i.due }, { label: t('rk.col.status'), get: (r) => t(`portal.invStatus.${r.st}`) }, { label: t('rk.col.total'), get: (r) => r.i.total }, { label: t('portal.reports.owed'), get: (r) => balanceOf(vvs, r.i) }]} />}
            {access.can('portal', 'invoices', 'create') && <Btn icon={FilePlus2} onClick={() => setAdding(true)}>{t('portal.inv.new')}</Btn>}
          </>
        }
      />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kpi icon={Wallet} label={t('portal.inv.kOutstanding')} value={vndShort(sum((r) => r.i.status === 'issued'))} unit={t('portal.inv.kOpen', { count: list.filter((r) => r.i.status === 'issued').length })} />
        <Kpi icon={AlarmClock} label={t('portal.inv.kOverdue')} value={vndShort(sum((r) => r.st === 'overdue'))} unit={t('portal.inv.kOpen', { count: list.filter((r) => r.st === 'overdue').length })} down />
        <Kpi icon={CircleDollarSign} label={t('portal.inv.kCollected')} value={vndShort(collected)} unit={t('portal.inv.kMonth')} />
      </Reveal>
      <Reveal i={1} className="mt-5">
        <Tabs value={tab} onChange={setTab} options={TABS.map((s) => ({ value: s, label: s === 'all' ? t('portal.all') : t(`portal.invStatus.${s}`), count: s === 'all' ? list.length : list.filter((r) => r.st === s).length }))} />
      </Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="p-2 sm:p-3">
          <ul className="divide-y divide-black/[.05] md:hidden" data-list="invoices-mobile">
            {shown.map(({ i, st }) => (
              <li key={i.id}>
                <button type="button" data-invoice={i.number || i.id} onClick={() => setOpen(i.id)} className="flex w-full items-center justify-between gap-3 px-2 py-3 text-left">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-ink">{i.number || t('portal.inv.draft')}</span>
                    <span className="block truncate text-[11.5px] text-ink-4">{names.tenantName(i.tenantId)} · {fmtDay(i.due)}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[13px] font-bold tabular-nums">{vndShort(i.total)}</span>
                    <InvStatus status={st} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-left text-[12.5px]" data-table="invoices">
              <thead><tr>{['number', 'org', 'period', 'due', 'total', 'balance', 'status'].map((k) => <th key={k} className={thCls}>{t(`portal.inv.col.${k}`)}</th>)}</tr></thead>
              <tbody>
                {shown.map(({ i, st }) => (
                  <tr key={i.id} onClick={() => setOpen(i.id)} className="cursor-pointer border-t border-black/[.05] hover:bg-soft/70" data-invoice={i.number || i.id}>
                    <td className={cx(tdCls, 'font-semibold text-ink')}>{i.number || t('portal.inv.draft')}{i.reported && i.status === 'issued' && <span className="ml-1.5 text-[11px] font-semibold text-[#b97c0c]">{t('portal.inv.reportedShort')}</span>}</td>
                    <td className={tdCls}>{names.tenantName(i.tenantId)}</td>
                    <td className={tdCls}>{i.oneOff ? t('portal.inv.oneOff') : i.period.start.slice(0, 7)}</td>
                    <td className={cx(tdCls, st === 'overdue' && 'font-semibold text-[#c83e3e]')}>{i.status === 'draft' ? '—' : fmtDay(i.due)}{st === 'overdue' && <span className="block text-[11px]">{t('portal.inv.daysLate', { count: daysOverdue(i, vvs.asOf) })}</span>}</td>
                    <td className={cx(tdCls, 'tabular-nums')}>{vnd(i.total)}</td>
                    <td className={cx(tdCls, 'tabular-nums')}>{i.status === 'issued' ? vnd(balanceOf(vvs, i)) : i.status === 'paid' ? <span className="text-[#1d7a4c]">{vnd(paidOf(vvs, i))}</span> : '—'}</td>
                    <td className={tdCls}><InvStatus status={st} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && <p className="p-6 text-center text-[12.5px] text-ink-4">{t('portal.inv.none')}</p>}
        </Card>
      </Reveal>
      <InvoiceModal open={adding} onClose={() => setAdding(false)} />
      <InvoiceDrawer id={open} onClose={() => setOpen(null)} onNavigate={(p, x) => (setOpen(null), onNavigate(p, x))} />
    </div>
  );
}
