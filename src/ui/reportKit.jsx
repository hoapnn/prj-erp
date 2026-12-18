// Shared pieces for list and report pages: sortable headers, CSV export, range switch, column chart, ranked bars.
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { sortRows } from '../platform/report/aggregate';
import { toCsv } from '../platform/report/csv';
import '../platform/report/messages';
import { useI18n } from '../platform/i18n';
import { useUi } from '../platform/store';
import { downloadText } from './download';
import { Btn, Segmented, cx, useSize } from './ui';

/** Sort state for a table: sorted(rows, getters) applies the chosen column, `th` builds the clickable header */
export function useSort(initial = null) {
  const [sort, setSort] = useState(initial); // { key, dir } | null
  const toggle = (key) => setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
  const apply = (rows, getters) => (sort && getters[sort.key] ? sortRows(rows, getters[sort.key], sort.dir) : rows);
  return { sort, toggle, apply };
}

export const useSorted = (rows, getters, initial) => {
  const s = useSort(initial);
  // getters are static per page; the memo follows the rows and the chosen column
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return { ...s, rows: useMemo(() => s.apply(rows, getters), [rows, s.sort]) };
};

/** Header cell that sorts on click (aria-sort for screen readers) */
export function SortTh({ col, sort, onSort, children, className, right = false }) {
  const { t } = useI18n();
  const on = sort?.key === col;
  const Icon = !on ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className={cx('px-4 py-3', right && 'text-right', className)} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(col)} title={t('rk.sortBy', { col: typeof children === 'string' ? children : col })} className={cx('inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:text-ink', right && 'flex-row-reverse', on ? 'text-ink' : 'text-ink-4')}>
        {children}
        <Icon size={11} className={on ? '' : 'opacity-50'} />
      </button>
    </th>
  );
}

/** "Export CSV": columns [{ label, key | get }] and the rows currently shown */
export function ExportBtn({ filename, columns, rows, variant = 'soft', disabled = false }) {
  const { t } = useI18n();
  const { toast } = useUi();
  const run = async () => {
    if (!rows.length) return toast(t('rk.nothing'));
    const ok = await downloadText(filename, toCsv(columns, rows));
    if (ok) toast(t('rk.exported', { file: filename }));
  };
  return (
    <Btn variant={variant} icon={Download} onClick={run} disabled={disabled} aria-label={t('rk.export')}>
      <span className="max-[479px]:hidden">{t('rk.export')}</span>
    </Btn>
  );
}

const RANGES = ['month', 'quarter', 'year', '12m', 'all'];
export function RangeSwitch({ value, onChange, ranges = RANGES }) {
  const { t } = useI18n();
  return <Segmented size="sm" value={value} onChange={onChange} className="bg-[#f1f3f2]" options={ranges.map((r) => ({ value: r, label: t(`rk.range.${r}`) }))} />;
}

/** Single-series columns with a hover value; fmt formats the axis and tooltip */
export function ColumnChart({ labels, values, fmt = (v) => String(v), height = 220, color = 'rgb(var(--b-500))' }) {
  const [ref, { w }] = useSize();
  const [hover, setHover] = useState(null);
  const pad = { l: 8, r: 8, t: 14, b: 24 };
  const ih = height - pad.t - pad.b;
  const n = Math.max(1, labels.length);
  const slot = Math.max(10, w - pad.l - pad.r) / n;
  const bw = Math.max(8, Math.min(34, slot * 0.58));
  const max = Math.max(1, ...values.map((v) => Number(v) || 0));
  const y = (v) => pad.t + ih - (Math.max(0, Number(v) || 0) / max) * ih;
  return (
    <div ref={ref} className="relative w-full" style={{ height }} role="img" aria-label={labels.map((l, i) => `${l}: ${fmt(values[i])}`).join(', ')}>
      {w > 0 && (
        <svg width={w} height={height} className="absolute inset-0">
          <line x1={pad.l} x2={w - pad.r} y1={pad.t + ih} y2={pad.t + ih} stroke="rgba(0,0,0,.08)" />
          {labels.map((l, i) => {
            const x = pad.l + slot * i + (slot - bw) / 2;
            const top = y(values[i]);
            const h = Math.max(values[i] > 0 ? 2 : 0, pad.t + ih - top);
            return (
              <g key={`${l}-${i}`} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                <rect x={pad.l + slot * i} y={0} width={slot} height={height} fill="transparent" />
                <rect x={x} y={pad.t + ih - h} width={bw} height={h} rx={Math.min(6, bw / 2)} fill={color} opacity={hover === null || hover === i ? 1 : 0.45} />
                <text x={x + bw / 2} y={height - 7} textAnchor="middle" className="fill-[#a3a9a6] text-[10px] font-medium">
                  {l}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && w > 0 && (
        <div className="pointer-events-none absolute z-10 rounded-xl bg-ink px-3 py-1.5 text-[11.5px] text-white shadow-pop" style={{ left: Math.max(0, Math.min(pad.l + slot * hover + slot / 2 - 45, w - 100)), top: Math.max(0, y(values[hover]) - 44) }}>
          <div className="font-semibold text-white/60">{labels[hover]}</div>
          <b>{fmt(values[hover])}</b>
        </div>
      )}
    </div>
  );
}

/** Ranked bars: items [{ key, label, value, right? , other? }] scaled to the largest */
export function RankList({ items, empty }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{empty}</p>;
  return (
    <div className="space-y-2.5">
      {items.map((i) => (
        <div key={i.key}>
          <div className="flex justify-between gap-3 text-[12.5px]">
            <span className={cx('min-w-0 truncate font-semibold', i.other ? 'text-ink-3' : 'text-ink')}>{i.label}</span>
            <span className="shrink-0 tabular-nums text-ink-3">{i.right}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-black/[.05]">
            <div className={cx('h-full rounded-full', i.other ? 'bg-ink-4/40' : 'bg-brand-500')} style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
