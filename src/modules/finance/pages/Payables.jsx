// Payables: vendor bills recorded in Purchasing, what's left to pay on each, and payments to vendors (PC- vouchers).
import { AlarmClock, CalendarClock, Download, HandCoins, Search, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { TODAY_ISO, dayDiff, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, Empty, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import PayBillModal from '../components/PayBillModal';
import { AGING, agingBucket, useFinance, usePayables, useToBase } from '../store';

const TONE = { open: 'blue', partial: 'violet', overdue: 'red', paid: 'green' };

export default function Payables({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const bills = usePayables();
  const billPayments = useFinance((s) => s.billPayments);
  const [filter, setFilter] = useState('open');
  const [q, setQ] = useState('');
  const [pay, setPay] = useState(null);
  useEffect(() => {
    if (params?.bill) setPay(params.bill);
  }, [params?.bill]);
  const base = md.business.currency;
  const money = (n) => fmtMoney(n, base);
  const s = stripAccents(q.trim().toLowerCase());
  const shown = bills
    .filter((b) => (filter === 'all' ? true : filter === 'open' ? b.balance > 0 : filter === 'overdue' ? b.state === 'overdue' : b.state === 'paid'))
    .filter((b) => !s || stripAccents(`${b.number} ${b.vendorInvoice} ${b.vendorName} ${b.poNumber}`.toLowerCase()).includes(s))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const m = useMemo(() => {
    const open = bills.filter((b) => b.balance > 0);
    const sum = (list) => list.reduce((x, b) => x + toBase(b.balance, b.currency), 0);
    const vendors = {};
    for (const b of open) {
      const v = (vendors[b.vendorName] ||= { name: b.vendorName, total: 0, ...Object.fromEntries(AGING.map(([k]) => [k, 0])) });
      const amt = toBase(b.balance, b.currency);
      v.total += amt;
      v[agingBucket(b.late)] += amt;
    }
    return {
      owed: sum(open),
      late: sum(open.filter((b) => b.late > 0)),
      week: sum(open.filter((b) => b.late <= 0 && dayDiff(b.dueDate) <= 7)),
      paidMonth: billPayments.filter((p) => p.date.startsWith(TODAY_ISO.slice(0, 7))).reduce((x, p) => x + toBase(p.amount, p.currency), 0),
      vendors: Object.values(vendors).sort((a, b) => b.total - a.total),
      count: open.length,
    };
  }, [bills, billPayments, toBase]);
  const csv = () => {
    const rows = [['Bill', 'Vendor invoice', 'Vendor', 'PO', 'Date', 'Due', 'Currency', 'Total', 'Paid', 'To pay'], ...bills.map((b) => [b.number, b.vendorInvoice, b.vendorName, b.poNumber, b.date, b.dueDate, b.currency, b.total, b.paid, b.balance])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'payables.csv';
    a.click();
  };
  const canPay = access.can('finance', 'payables', 'create');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('finance.payables.eyebrow')}
        title={t('finance.payables.title')}
        subtitle={t('finance.payables.subtitle', { count: m.count, owed: money(m.owed) })}
        actions={access.can('finance', 'payables', 'export') && <Btn variant="soft" icon={Download} onClick={csv}>{t('finance.payables.export')}</Btn>}
      />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Wallet} label={t('finance.payables.owed')} value={money(m.owed)} />
        <Kpi icon={AlarmClock} label={t('finance.payables.late')} value={money(m.late)} down={m.late > 0} />
        <Kpi icon={CalendarClock} label={t('finance.payables.week')} value={money(m.week)} />
        <Kpi icon={HandCoins} label={t('finance.payables.paidMonth')} value={money(m.paidMonth)} />
      </Reveal>
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto"><Segmented size="sm" value={filter} onChange={setFilter} className="w-max bg-[#f1f3f2]" options={['open', 'overdue', 'paid', 'all'].map((v) => ({ value: v, label: t(`finance.payables.${v}`) }))} /></div>
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('finance.search')} aria-label={t('finance.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={HandCoins} title={t('finance.payables.empty')} text={t('finance.payables.emptyText')} />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[820px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'vendor', 'invoice', 'po', 'due', 'status'].map((k) => (
                    <th key={k} className="px-4 py-3">{t(`finance.payables.col.${k}`)}</th>
                  ))}
                  <th className="px-4 py-3 text-right">{t('finance.payables.col.total')}</th>
                  <th className="px-4 py-3 text-right">{t('finance.payables.col.balance')}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => (
                  <tr key={b.id} className="border-t border-black/[.05] bg-white/60">
                    <td className="px-4 py-2.5 font-semibold text-ink">{b.number}</td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{b.vendorName}</td>
                    <td className="px-4 py-2.5 text-ink-3">{b.vendorInvoice}</td>
                    <td className="px-4 py-2.5 text-ink-3">{b.poNumber}</td>
                    <td className={cx('px-4 py-2.5', b.late > 0 ? 'font-semibold text-[#d64545]' : 'text-ink-3')}>
                      {fmtDay(b.dueDate)}
                      {b.late > 0 && <span className="block text-[11px]">{t('finance.payables.daysLate', { days: b.late })}</span>}
                    </td>
                    <td className="px-4 py-2.5"><Pill tone={TONE[b.state]}>{t(`finance.status.${b.state}`)}</Pill></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(b.total, b.currency)}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fmtMoney(b.balance, b.currency)}</td>
                    <td className="px-4 py-2.5 text-right">{canPay && b.balance > 0 && <Btn variant="soft" onClick={() => setPay(b.id)}>{t('finance.payables.pay')}</Btn>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      {m.vendors.length > 0 && (
        <Reveal i={3} className="mt-4">
          <Card className="p-5">
            <CardTitle title={t('finance.payables.byVendor')} subtitle={t('finance.payables.byVendorSub')} />
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[12.5px]">
                <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                  <tr>
                    <th className="py-2 pr-3">{t('finance.payables.col.vendor')}</th>
                    {AGING.map(([k]) => <th key={k} className="px-2 py-2 text-right">{t(`finance.aging.${k}`)}</th>)}
                    <th className="py-2 pl-2 text-right">{t('finance.payables.owed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {m.vendors.map((v) => (
                    <tr key={v.name} className="border-t border-black/[.05]">
                      <td className="py-2.5 pr-3 font-semibold text-ink">{v.name}</td>
                      {AGING.map(([k]) => <td key={k} className={cx('px-2 py-2.5 text-right tabular-nums', k !== 'current' && v[k] > 0 ? 'font-semibold text-[#d64545]' : 'text-ink-3')}>{v[k] ? money(v[k]) : '—'}</td>)}
                      <td className="py-2.5 pl-2 text-right font-bold tabular-nums">{money(v.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </Reveal>
      )}
      <PayBillModal open={pay != null} onClose={() => setPay(null)} billId={pay} />
    </div>
  );
}
