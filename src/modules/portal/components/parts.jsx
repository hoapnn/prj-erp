// Small pieces shared by the VVS portal pages: status tags, money, names across organizations, rows and stats.
import { Building2 } from 'lucide-react';
import { useCallback } from 'react';
import { MODULES } from '../../../platform/data/erp';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useVvs } from '../../../platform/store';
import { cx } from '../../../ui/ui';

export const MOD = Object.fromEntries(MODULES.map((m) => [m.id, m]));
export const vnd = (n) => fmtMoney(n || 0, 'VND');
/** 23.100.000 ₫ → "23,1M ₫" for tight places (KPIs, tables on a phone) */
export const vndShort = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e9) return `${(v / 1e9).toFixed(2).replace(/\.?0+$/, '')}B\u00a0₫`;
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M\u00a0₫`;
  return vnd(v);
};

// The portal's accent is harbour blue, so tones are spelled out (Pill's green follows the accent)
const TONE = { green: 'bg-[#e6f4ec] text-[#1d7a4c]', amber: 'bg-[#fdf3dc] text-[#b97c0c]', red: 'bg-[#fdecec] text-[#d24545]', blue: 'bg-[#e4eef5] text-[#1d4f6e]', grey: 'bg-[#eef0ef] text-ink-3' };
export function Tag({ tone = 'grey', children, className }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-[3px] text-[11px] font-semibold', TONE[tone] || TONE.grey, className)}>{children}</span>;
}
const TENANT_TONE = { active: 'green', trial: 'amber', suspended: 'red' };
const SUB_TONE = { trial: 'amber', active: 'green', past_due: 'amber', suspended: 'red', cancelled: 'grey', internal: 'blue' };
const INV_TONE = { draft: 'grey', issued: 'blue', overdue: 'red', paid: 'green', void: 'grey' };
export function TenantStatus({ status }) {
  const { t } = useI18n();
  return <Tag tone={TENANT_TONE[status]}>{t(`portal.tenantStatus.${status}`)}</Tag>;
}
export function SubStatus({ status }) {
  const { t } = useI18n();
  return <Tag tone={SUB_TONE[status]}>{t(`portal.subStatus.${status}`)}</Tag>;
}
export function InvStatus({ status }) {
  const { t } = useI18n();
  return <Tag tone={INV_TONE[status]}>{t(`portal.invStatus.${status}`)}</Tag>;
}

export function ModuleChip({ id, size = 20 }) {
  const m = MOD[id];
  const Icon = m?.icon;
  return (
    <span title={m?.name || id} className="grid shrink-0 place-items-center rounded-md text-white" style={{ background: m?.color || '#555', width: size, height: size }}>
      {Icon && <Icon size={size * 0.5} />}
    </span>
  );
}
export function TenantBadge({ size = 36 }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700" style={{ width: size, height: size }}>
      <Building2 size={size * 0.46} />
    </span>
  );
}

/** Names of people and organizations anywhere on the platform (operators, tenants' admins), and "system" */
export function useNames() {
  const { tenants, data } = useVvs();
  const { t } = useI18n();
  const tenant = useCallback((id) => tenants.find((x) => x.id === id), [tenants]);
  const person = useCallback(
    (id, tenantId) => {
      if (!id) return '';
      if (id === 'system') return t('portal.system.actor');
      const lists = tenantId ? [data[tenantId]?.users || []] : Object.values(data).map((d) => d.users);
      for (const l of lists) {
        const u = l.find((x) => x.id === id);
        if (u) return u.name;
      }
      return id;
    },
    [data, t],
  );
  return { tenant, tenantName: (id) => tenant(id)?.name || id, person };
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white/70 px-3.5 py-2.5 ring-1 ring-black/[.04]">
      <p className="truncate text-[11.5px] font-medium text-ink-4">{label}</p>
      <p className={cx('mt-0.5 truncate text-[15px] font-bold tracking-[-0.01em] tabular-nums', tone === 'red' ? 'text-[#c83e3e]' : 'text-ink')} title={typeof value === 'string' ? value : undefined}>
        {value}
      </p>
      {sub && <p className="truncate text-[11px] text-ink-4">{sub}</p>}
    </div>
  );
}

export const emptyCls = 'rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4';
export const thCls = 'py-2 pr-3 text-[11px] font-bold uppercase tracking-wide text-ink-4';
export const tdCls = 'py-2.5 pr-3 align-middle';

/** Tabs as a row of buttons (wraps on a phone) */
export function Tabs({ value, onChange, options }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.value} role="tab" type="button" aria-selected={value === o.value} onClick={() => onChange(o.value)} className={cx('flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition', value === o.value ? 'bg-ink text-white' : 'bg-white text-ink-2 shadow-chip hover:bg-soft')}>
          {o.label}
          {o.count != null && <span className={cx('rounded-full px-1.5 text-[10.5px]', value === o.value ? 'bg-white/20' : 'bg-soft text-ink-3')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Download a text file (licence files, CSV exports) */
export function download(name, text, type = 'text/plain') {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    /* sandboxed frame without downloads */
  }
}

export { requestLabelOf as requestLabel } from '../logic';
