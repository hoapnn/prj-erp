import { AlarmClock, Banknote, FilePlus2, Landmark, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import PaymentModal from '../components/PaymentModal';
import { AGING, agingBucket, useFinance, useFinanceActions, useFinanceAvailable, useInvoices, useToBase } from '../store';

const TONES = { current: 'rgb(var(--b-400))', d30: '#e0a43a', d60: '#e07b3a', d90: '#d65a45', d90p: '#a8322b' };

export default function Dashboard({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const invoices = useInvoices();
  const payments = useFinance((s) => s.payments);
  const queue = useFinance((s) => s.queue);
  const ok = useFinanceAvailable();
  const act = useFinanceActions();
  const toBase = useToBase();
  const base = md.business.currency;
  const [pay, setPay] = useState(null);
  const m = useMemo(() => {
    const open = invoices.filter((i) => i.status === 'issued' && i.balance > 0);
    const owed = open.reduce((s, i) => s + toBase(i.balance, i.currency), 0);
    const overdue = open.filter((i) => i.late > 0);
    const month = TODAY_ISO.slice(0, 7);
    const collected = payments.filter((p) => p.date.startsWith(month)).reduce((s, p) => s + toBase(p.amount, p.currency), 0);
    const aging = Object.fromEntries(AGING.map(([k]) => [k, 0]));
    for (const i of open) aging[agingBucket(i.late)] += toBase(i.balance, i.currency);
    return { owed, overdue: overdue.sort((a, b) => b.late - a.late), overdueSum: overdue.reduce((s, i) => s + toBase(i.balance, i.currency), 0), collected, aging, recent: [...payments].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5) };
  }, [invoices, payments, toBase]);
  const ready = Object.values(queue).sort((a, b) => (a.id === params?.queue ? -1 : b.id === params?.queue ? 1 : 0));
  const canInvoice = ok && access.can('finance', 'invoices', 'create');
  const invoiceOf = (id) => invoices.find((i) => i.id === id);

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('finance.dashboard.eyebrow')}
        title={t('finance.dashboard.title')}
        subtitle={t('finance.dashboard.subtitle', { owed: fmtMoney(m.owed, base), overdue: fmtMoney(m.overdueSum, base) })}
        actions={access.can('finance', 'payments', 'create') && <Btn icon={Banknote} onClick={() => setPay('')}>{t('finance.recordPayment')}</Btn>}
      />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Wallet} label={t('finance.dashboard.kOwed')} value={fmtMoney(m.owed, base)} />
        <Kpi icon={AlarmClock} label={t('finance.dashboard.kOverdue')} value={fmtMoney(m.overdueSum, base)} />
        <Kpi icon={Landmark} label={t('finance.dashboard.kCollected')} value={fmtMoney(m.collected, base)} />
        <Kpi icon={FilePlus2} label={t('finance.dashboard.kReady')} value={ready.length} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <CardTitle title={t('finance.dashboard.ready')} />
          <div className="mt-2 space-y-1.5">
            {ready.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('finance.dashboard.readyEmpty')}</p>}
            {ready.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="text-ink">{o.number}</b> <span className="text-ink-3">· {o.company}</span>
                </span>
                {canInvoice && (
                  <span className="flex gap-1.5">
                    <Btn variant="ghost" onClick={() => act.skip(o.id)}>
                      {t('finance.dashboard.skip')}
                    </Btn>
                    <Btn
                      variant="soft"
                      onClick={() => {
                        const inv = act.fromOrder(o);
                        onNavigate('finance-invoices', { invoice: inv.id });
                      }}
                    >
                      {t('finance.dashboard.createInvoice')}
                    </Btn>
                  </span>
                )}
              </div>
            ))}
          </div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('finance.dashboard.overdue')}</p>
          <div className="space-y-1">
            {m.overdue.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('finance.dashboard.overdueEmpty')}</p>}
            {m.overdue.map((i) => (
              <button key={i.id} type="button" onClick={() => onNavigate('finance-invoices', { invoice: i.id })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <Pill tone="red">{t('finance.dashboard.late', { days: i.late })}</Pill>
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="whitespace-nowrap text-ink">{i.number}</b> <span className="block truncate text-ink-3 sm:inline">{i.company}</span>
                </span>
                <span className="shrink-0 text-right text-[12.5px] font-bold tabular-nums">{fmtMoney(i.balance, i.currency)}</span>
              </button>
            ))}
          </div>
        </Card>
        <div className="space-y-5">
          <Card className="p-5">
            <CardTitle title={t('finance.dashboard.aging')} />
            <div className="mt-2">
              {AGING.map(([k]) => (
                <MeterRow key={k} label={t(`finance.aging.${k}`)} value={m.aging[k]} max={m.owed} right={fmtMoney(m.aging[k], base)} color={TONES[k]} />
              ))}
            </div>
            <button type="button" onClick={() => onNavigate('finance-receivables')} className="mt-2 text-[12px] font-semibold text-brand-700 hover:underline">
              {t('finance.nav.receivables')} →
            </button>
          </Card>
          <AssetJournal />
          <Card className="p-5">
            <CardTitle title={t('finance.dashboard.recent')} />
            <div className="mt-2 space-y-1">
              {m.recent.map((p) => (
                <button key={p.id} type="button" onClick={() => onNavigate('finance-invoices', { invoice: p.invoice })} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[12.5px] hover:bg-white">
                  <span className="min-w-0 flex-1">
                    <b className="text-ink">{p.company}</b>
                    <span className="block text-[11px] text-ink-4">
                      {p.number} · {invoiceOf(p.invoice)?.number} · {fmtDay(p.date)}
                    </span>
                  </span>
                  <span className="font-bold tabular-nums text-[#1f7d52]">+{fmtMoney(p.amount, p.currency)}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </Reveal>
      <PaymentModal open={pay != null} onClose={() => setPay(null)} invoiceId={pay} />
    </div>
  );
}

/** Asset costs posted by the Assets module: the latest close by account pair, and the months before it */
function AssetJournal() {
  const { t } = useI18n();
  const md = useMasterData();
  const journal = useFinance((s) => s.journal);
  const runs = journal?.runs || [];
  if (!runs.length) return null;
  const last = runs[0];
  const base = md.business.currency;
  const year = runs.filter((r) => r.period.startsWith(last.period.slice(0, 4))).reduce((n, r) => n + (r.total || 0), 0);
  return (
    <Card className="p-5" data-card="asset-journal">
      <CardTitle title={t('finance.dashboard.assets')} subtitle={t('finance.dashboard.assetsSub', { period: last.period, number: last.number })} />
      <ul className="mt-2 space-y-1 text-[12.5px]">
        {(last.entries || []).map((e) => (
          <li key={`${e.debit}${e.credit}`} className="flex justify-between gap-2"><span className="text-ink-3 tabular-nums">{t('finance.dashboard.entry', { debit: e.debit, credit: e.credit })}</span><b className="tabular-nums">{fmtMoney(e.amount, base)}</b></li>
        ))}
        <li className="flex justify-between gap-2 border-t border-black/[.06] pt-1.5"><span className="font-semibold">{t('finance.dashboard.assetsTotal', { period: last.period })}</span><b className="tabular-nums">{fmtMoney(last.total, base)}</b></li>
        <li className="flex justify-between gap-2 text-ink-4"><span>{t('finance.dashboard.assetsYear', { year: last.period.slice(0, 4) })}</span><span className="tabular-nums">{fmtMoney(year, base)}</span></li>
      </ul>
    </Card>
  );
}
