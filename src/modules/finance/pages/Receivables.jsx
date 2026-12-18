import { BellRing, Download, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { useCopy } from '../../../ui/clipboard';
import { Btn, Card, Empty, Field, PageHeader, Reveal, cx, inputCls } from '../../../ui/ui';
import '../messages.more';
import { overdueOf } from '../report';
import { AGING, agingBucket, useFinance, useFinanceActions, useInvoices, useToBase } from '../store';

export default function Receivables({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const base = md.business.currency;
  const toBase = useToBase();
  const invoices = useInvoices();
  const terms = useFinance((s) => s.terms);
  const act = useFinanceActions();
  const copy = useCopy();
  const remind = (company) => {
    const late = overdueOf(invoices, company);
    const lines = late.map((i) => t('finance.reminder.line', { number: i.number, due: fmtDay(i.dueDate), late: i.late, balance: fmtMoney(i.balance, i.currency) }));
    copy(t('finance.reminder.text', { company, lines: lines.join('\n') }), t('finance.reminder.label'));
  };
  const rows = useMemo(() => {
    const by = {};
    for (const i of invoices.filter((x) => x.status === 'issued' && x.balance > 0)) {
      const r = (by[i.company] ||= { company: i.company, total: 0, count: 0, ...Object.fromEntries(AGING.map(([k]) => [k, 0])) });
      const v = toBase(i.balance, i.currency);
      r[agingBucket(i.late)] += v;
      r.total += v;
      r.count += 1;
    }
    return Object.values(by).sort((a, b) => b.total - a.total);
  }, [invoices, toBase]);
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const exportCsv = () => {
    const head = [t('finance.receivables.customer'), ...AGING.map(([k]) => t(`finance.aging.${k}`)), t('finance.receivables.total')];
    const lines = [head, ...rows.map((r) => [r.company, ...AGING.map(([k]) => r[k]), r.total])].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','));
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })), download: `receivables-${base}.csv` });
    a.click();
  };
  const cols = AGING.map(([k]) => k);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('finance.receivables.eyebrow')} title={t('finance.receivables.title')} subtitle={t('finance.receivables.subtitle')} actions={access.can('finance', 'receivables', 'export') && rows.length > 0 && <Btn variant="soft" icon={Download} onClick={exportCsv}>{t('finance.receivables.export')}</Btn>} />
      <Reveal i={1} className="mt-5">
        {rows.length === 0 ? (
          <Empty icon={Wallet} title={t('finance.receivables.empty')} text="" />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[820px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  <th className="px-4 py-3">{t('finance.receivables.customer')}</th>
                  {cols.map((k) => (
                    <th key={k} className="px-4 py-3 text-right">
                      {t(`finance.aging.${k}`)}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">{t('finance.receivables.total')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.company} onClick={() => onNavigate('finance-invoices', { q: r.company, status: 'all' })} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                    <td className="px-4 py-2.5 font-semibold text-ink">{r.company}</td>
                    {cols.map((k) => (
                      <td key={k} className={cx('px-4 py-2.5 text-right tabular-nums', r[k] ? (k === 'current' ? 'text-ink-2' : 'font-semibold text-[#c2410c]') : 'text-ink-4')}>
                        {r[k] ? fmtMoney(r[k], base) : '—'}
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fmtMoney(r.total, base)}</td>
                    <td className="px-2 py-1.5 text-right">
                      {overdueOf(invoices, r.company).length > 0 && (
                        <Btn variant="soft" icon={BellRing} aria-label={`${t('finance.reminder.copy')} ${r.company}`} title={t('finance.reminder.copy')} onClick={(e) => (e.stopPropagation(), remind(r.company))} />
                      )}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-black/[.08] bg-white font-bold">
                  <td className="px-4 py-2.5 text-ink">{t('finance.receivables.total')}</td>
                  {cols.map((k) => (
                    <td key={k} className="px-4 py-2.5 text-right tabular-nums">
                      {fmtMoney(sum(k), base)}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(sum('total'), base)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      <Reveal i={2} className="mt-5">
        <Card className="max-w-[420px] p-5">
          <Field label={t('finance.receivables.terms')} hint={t('finance.receivables.termsHint')}>
            <div className="flex items-center gap-2">
              <input type="number" min="0" max="180" value={terms} disabled={!access.can('finance', 'invoices', 'edit')} onChange={(e) => act.setTerms(e.target.value)} className={cx(inputCls, '!w-[110px]')} aria-label={t('finance.receivables.terms')} />
              <span className="text-[12.5px] text-ink-3">{t('finance.receivables.days')}</span>
            </div>
          </Field>
        </Card>
      </Reveal>
    </div>
  );
}
