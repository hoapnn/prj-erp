import { fmtK } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { Ring, cx } from '../../../ui/ui';
import { useAccess, useMetrics } from '../store';

/** Quarter quota ring at the bottom of the CRM sidebar (SidebarCard in the manifest) */
export default function QuotaCard({ expanded: isOpen, onNavigate }) {
  const m = useMetrics();
  const access = useAccess();
  const { t } = useI18n();
  if (!access.can('crm', 'reports')) return null;
  return (
    <button
      type="button"
      onClick={() => onNavigate('reports')}
      className={cx(
        'relative ml-4 flex h-[58px] items-center overflow-hidden rounded-[22px] [@media(max-height:760px)]:hidden bg-black/[.22] text-left shadow-[inset_0_1px_0_rgba(255,255,255,.06),inset_0_0_0_1px_rgba(255,255,255,.04)] transition-[width,background-color] duration-300 hover:bg-black/30',
        isOpen ? 'w-[216px]' : 'ml-[17px] w-[56px] rounded-full',
      )}
      aria-label={`Q4 quota ${m.quotaPct}%`}
    >
      <Ring value={m.quotaPct} size={39} stroke={3.4} className={cx('absolute transition-[left] duration-300', isOpen ? 'left-[9px]' : 'left-[8.5px]')}>
        <span className="text-[8.5px] font-bold tracking-tight text-white">{m.quotaPct}%</span>
      </Ring>
      <span className={cx('absolute left-[62px] whitespace-nowrap leading-tight transition-opacity duration-300', isOpen ? 'opacity-100' : 'opacity-0')}>
        <span className="block text-[13px] font-semibold text-white">{t('shell.sidebar.quota')}</span>
        <span className="block text-[10.5px] font-medium text-white/45">{t('shell.sidebar.quotaOf', { won: fmtK(m.revenueWon), quota: fmtK(m.quota) })}</span>
      </span>
    </button>
  );
}
