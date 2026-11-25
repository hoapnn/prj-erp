import { Building2 } from 'lucide-react';
import { useI18n } from '../../../../platform/i18n';
import { Avatar, cx } from '../../../../ui/ui';
import { useDirectory } from '../common';

const LINE = 'bg-black/[.14]';

function NodeCard({ d, count, head, selected, onSelect, compact }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => onSelect(d.id)}
      aria-pressed={selected}
      className={cx(
        'relative w-full rounded-2xl bg-white text-left shadow-card outline-none transition hover:-translate-y-px hover:shadow-[0_2px_4px_rgba(16,24,20,.05),0_10px_24px_-10px_rgba(16,24,20,.25)] focus-visible:ring-2 focus-visible:ring-brand-400/70',
        compact ? 'p-2.5' : 'p-3',
        selected ? 'ring-2 ring-brand-400' : 'ring-1 ring-black/[.05]',
      )}
    >
      <span className="flex items-center gap-1.5">
        <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', selected ? 'bg-brand-500' : 'bg-brand-300')} />
        <span className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-ink-4">{d.code || '—'}</span>
        <span className="ml-auto shrink-0 rounded-full bg-black/[.05] px-1.5 text-[10.5px] font-bold tabular-nums text-ink-3" title={t('adminOrg.chart.people', { count })}>
          {count}
        </span>
      </span>
      <span className={cx('mt-1 line-clamp-2 block font-semibold leading-snug text-ink', compact ? 'text-[12px]' : 'text-[13px]')}>{d.name}</span>
      <span className="mt-2 flex items-center gap-1.5">
        {head ? (
          <Avatar name={head.name} size={compact ? 20 : 22} me={head.id === 'ava'} />
        ) : (
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#eef0ef] text-ink-4">
            <Building2 size={10} />
          </span>
        )}
        <span className={cx('min-w-0 truncate text-[11px]', head ? 'font-medium text-ink-2' : 'text-ink-4')}>{head ? head.name : t('adminOrg.chart.noHead')}</span>
      </span>
    </button>
  );
}

/**
 * Compact top-down chart: the top department, its direct children side by side, deeper levels stacked
 * under their parent with a spine, so the chart stays a few columns wide. Pure HTML/CSS.
 */
export default function OrgChart({ kids, counts, selectedId, onSelect }) {
  const { t } = useI18n();
  const { userById } = useDirectory();
  const card = (d, compact) => <NodeCard d={d} count={counts[d.id] || 0} head={userById[d.head]} selected={d.id === selectedId} onSelect={onSelect} compact={compact} />;

  // deeper levels: a vertical spine on the left with a tick into each card
  const stack = (parent) => {
    const ch = kids[parent.id] || [];
    if (!ch.length) return null;
    return (
      <div className="pl-6">
        {ch.map((c, i) => (
          <div key={c.id} className="relative pt-3">
            <span aria-hidden className={cx('absolute -left-3 top-0 w-px', LINE)} style={{ bottom: i === ch.length - 1 ? 'auto' : 0, height: i === ch.length - 1 ? 34 : undefined }} />
            <span aria-hidden className={cx('absolute -left-3 top-[34px] h-px w-3', LINE)} />
            {card(c, true)}
            {stack(c)}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <p className="mb-3 text-[12px] text-ink-4">{t('adminOrg.chart.hint')}</p>
      <div className="-mx-1 overflow-x-auto px-1 pb-3" role="group" aria-label={t('adminOrg.chart.label')}>
        {(kids.__top || []).map((root) => {
          const top = kids[root.id] || [];
          return (
            <div key={root.id} className="mx-auto flex w-max flex-col items-center py-1">
              <div className="w-[208px]">{card(root)}</div>
              {top.length > 0 && <span aria-hidden className={cx('h-5 w-px', LINE)} />}
              <div className="flex items-start">
                {top.map((c, i) => (
                  <div key={c.id} className="relative flex flex-col items-center px-1.5">
                    {top.length > 1 && <span aria-hidden className={cx('absolute top-0 h-px', LINE, i === 0 ? 'left-1/2 right-0' : i === top.length - 1 ? 'left-0 right-1/2' : 'left-0 right-0')} />}
                    <span aria-hidden className={cx('h-5 w-px', LINE)} />
                    <div className="w-[184px]">
                      {card(c)}
                      {stack(c)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
