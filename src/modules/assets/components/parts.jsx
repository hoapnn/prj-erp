// Small pieces shared by the Assets pages: status pills, kind badges, people, money in the organization's
// currency, CSV download, filters and the phone/desktop list.
import { Box, Cloud, Laptop, Wrench } from 'lucide-react';
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData, useStore as usePlatform } from '../../../platform/store';
import { Avatar, Pill, cx } from '../../../ui/ui';
import { toCsv } from '../logic';
import { ASSET_STATUS, MAINT_STATUS, REQ_STATUS, SUB_STATUS } from '../store';

export function StatusPill({ status }) {
  const { t } = useI18n();
  const [label, tone] = ASSET_STATUS[status] || ASSET_STATUS.in_stock;
  return <Pill tone={tone}>{t(label)}</Pill>;
}
export function SubPill({ status }) {
  const { t } = useI18n();
  const [label, tone] = SUB_STATUS[status] || SUB_STATUS.active;
  return <Pill tone={tone}>{t(label)}</Pill>;
}
export function ReqPill({ status }) {
  const { t } = useI18n();
  const [label, tone] = REQ_STATUS[status] || REQ_STATUS.pending;
  return <Pill tone={tone}>{t(label)}</Pill>;
}
export function MaintPill({ status }) {
  const { t } = useI18n();
  const [label, tone] = MAINT_STATUS[status] || MAINT_STATUS.scheduled;
  return <Pill tone={tone}>{t(label)}</Pill>;
}
const KIND = { fixed: [Laptop, 'bg-[#e6f1f1] text-[#2f6f73]'], tool: [Wrench, 'bg-[#fdf3dc] text-[#a06a0a]'], subscription: [Cloud, 'bg-[#eaf0fd] text-[#4361c9]'] };
export function KindBadge({ kind, size = 34 }) {
  const [Icon, tone] = KIND[kind] || [Box, 'bg-brand-50 text-brand-600'];
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-xl', tone)} style={{ width: size, height: size }} aria-hidden>
      <Icon size={size * 0.48} />
    </span>
  );
}
export function KindLabel({ kind }) {
  const { t } = useI18n();
  return <span className="text-[11.5px] font-semibold text-ink-4">{t(`assets.kind.${kind}`)}</span>;
}

/** Money in the organization's currency */
export function useMoney() {
  const md = useMasterData();
  const cur = md.business.currency;
  return useMemo(() => ({ cur, fmt: (n) => fmtMoney(Number(n) || 0, cur) }), [cur]);
}

/** The organization's people and departments */
export function useDirectory() {
  const { state } = usePlatform();
  const { users, departments } = state.erp;
  return useMemo(() => {
    const people = users.filter((u) => u.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
    return { people, all: users, departments, user: (id) => users.find((u) => u.id === id), dept: (id) => departments.find((d) => d.id === id), name: (id) => users.find((u) => u.id === id)?.name || id || '—' };
  }, [users, departments]);
}

export function Person({ id, size = 24, sub }) {
  const dir = useDirectory();
  const u = dir.user(id);
  if (!id) return <span className="text-ink-4">—</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={u?.name || id} size={size} />
      <span className="min-w-0">
        <span className={cx('block truncate font-semibold text-ink', u?.status === 'suspended' && 'line-through decoration-ink-4')}>{u?.name || id}</span>
        {sub && <span className="block truncate text-[11px] text-ink-4">{sub}</span>}
      </span>
    </span>
  );
}

/** Save rows as a CSV file */
export function downloadCsv(name, rows) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const selectCls = 'h-10 rounded-full bg-[#f1f3f2] px-3.5 text-[12.5px] font-semibold text-ink outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300';
export const searchCls = 'h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300';
export const emptyCls = 'rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4';
export const tableWrap = 'overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]';
export const th = 'px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-ink-4';
export const td = 'px-4 py-2.5';
export const trCls = 'cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white';

/** Label / value row of a details card */
export function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 border-t border-black/[.05] py-2 text-[12.5px] first:border-t-0">
      <span className="shrink-0 text-ink-4">{label}</span>
      <span className="min-w-0 text-right font-semibold text-ink">{children ?? '—'}</span>
    </div>
  );
}
