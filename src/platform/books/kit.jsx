// Shared pieces of the accounting screens (chart of accounts, journal, ledger, trial balance, statements, periods).
// Amounts from the server are integers in the smallest unit of the accounting currency (đồng; cents for USD).
import { useMemo } from 'react';
import { fmtMoney } from '../format';
import { useMasterData } from '../store';
import { useI18n } from '../i18n';
import './messages';
import './messages2';
import './messages3';
import './messages4';

/** Digits after the decimal point of an accounting currency */
export const precisionOf = (cur) => (['VND', 'JPY', 'KRW'].includes(cur) ? 0 : 2);

/** Money formatter for minor-unit integers in the tenant's accounting currency; null/0 shows as an empty dash when `dash` */
export function useBookMoney() {
  const md = useMasterData();
  const cur = md.business.currency;
  return useMemo(() => {
    const p = 10 ** precisionOf(cur);
    const f = (minor, { dash = false } = {}) => (dash && !minor ? '' : fmtMoney(Number(minor || 0) / p, cur));
    f.currency = cur;
    f.toMinor = (v) => Math.round(Number(v || 0) * p);
    f.fromMinor = (v) => Number(v || 0) / p;
    return f;
  }, [cur]);
}

/** CSV text from rows (array of arrays); quotes cells, Excel-friendly BOM added on download */
export const toCsv = (rows) => rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');

export function downloadCsv(name, rows) {
  window.dispatchEvent(new CustomEvent('erp:export', { detail: { name } })); // the event log hears about exports
  const blob = new Blob([`﻿${toCsv(rows)}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** First and last day of a calendar month 'YYYY-MM' */
export const monthRange = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` };
};

/**
 * Period choice for reports: a fiscal period from the server, or a free date range.
 * value: { from, to }; options come from /finance/periods (each with start_date, end_date, period_no, fiscal_year).
 */
export function PeriodPicker({ periods, value, onChange }) {
  const { t } = useI18n();
  const sel = periods.find((p) => p.start_date === value.from && p.end_date === value.to)?.id || '';
  const inputCls = 'h-10 rounded-lg border border-black/10 bg-white px-3 text-[13px] text-ink outline-none focus:border-accent';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={t('books.period')}
        value={sel}
        onChange={(e) => {
          const p = periods.find((x) => x.id === e.target.value);
          if (p) onChange({ from: p.start_date, to: p.end_date });
        }}
        className={`${inputCls} min-w-[150px]`}
      >
        <option value="">{t('books.customRange')}</option>
        {periods.map((p) => (
          <option key={p.id} value={p.id}>{`${p.fiscal_year} · ${t('books.periodNo', { n: p.period_no })}`}</option>
        ))}
      </select>
      <input type="date" aria-label={t('books.from')} value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} className={inputCls} />
      <span className="text-ink-4">→</span>
      <input type="date" aria-label={t('books.to')} value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} className={inputCls} />
    </div>
  );
}

/** Default report range: the period that contains today, else the latest period */
export function defaultRange(periods, today) {
  const p = periods.find((x) => x.start_date <= today && x.end_date >= today) || periods[periods.length - 1];
  return p ? { from: p.start_date, to: p.end_date } : { from: `${today.slice(0, 4)}-01-01`, to: today };
}
