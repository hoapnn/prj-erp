import { motion } from 'framer-motion';
import { ArrowRight, Lock, TriangleAlert, Users } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { Card, EASE, Pill, Toggle, cx, inputCls } from '../../../../ui/ui';
import { ModuleTile } from '../common';
import { seatTone } from './seats';

// CRM and Administration are the screens of this app: they can't be switched off from inside it
export const LOCKED = new Set(['crm', 'admin']);

function SeatsInput({ module, stats, onSave }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(null);
  const label = t(`admin.modules.${module.id}`);
  const n = draft == null ? null : Number(draft);
  const error = draft == null ? '' : !/^\d+$/.test(draft.trim()) || n < 1 || n > 9999 ? t('adminModules.seats.invalid') : n < stats.used ? t('adminModules.seats.belowUsed', { used: stats.used }) : '';
  const commit = () => {
    if (draft == null) return;
    if (!error && n !== module.seats) onSave(n);
    if (!error) setDraft(null);
  };
  return (
    <>
      <input
        type="number"
        inputMode="numeric"
        min={Math.max(1, stats.used)}
        max={9999}
        value={draft ?? module.seats}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setDraft(null);
        }}
        aria-label={t('adminModules.seats.licensedLabel', { module: label })}
        aria-invalid={!!error || undefined}
        className={cx(inputCls, '!h-9 !w-[78px] !rounded-lg !px-2.5 text-right font-bold tabular-nums', error && '!shadow-[0_0_0_2px_rgba(210,69,69,.55)]')}
      />
      {error && (
        <span role="alert" className="basis-full text-right text-[11.5px] font-medium text-[#c43d3d]">
          {error}
        </span>
      )}
    </>
  );
}

export default function ModuleCard({ module: m, stats: s, canManage, canSeeUsers, onToggle, onSeats, onPeople }) {
  const { t, fmt } = useI18n();
  const name = t(`admin.modules.${m.id}`);
  const locked = LOCKED.has(m.id);
  const off = !m.enabled;
  return (
    <Card className={cx('flex h-full flex-col p-5 transition-shadow hover:shadow-card', off && 'bg-[#f7f8f7]')}>
      <div className="flex items-start gap-3">
        <ModuleTile module={m.id} size={40} className={cx('!rounded-[12px]', off && 'opacity-70 saturate-0')} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-bold tracking-[-0.01em] text-ink">{name}</h3>
          <p className="mt-0.5 flex items-center gap-1.5">
            <Pill tone={m.built ? 'green' : 'grey'}>{t(m.built ? 'adminModules.builtIn' : 'adminModules.separate')}</Pill>
            {off && <Pill tone="amber">{t('adminModules.disabled')}</Pill>}
          </p>
        </div>
        {locked ? (
          <span className="flex h-6 shrink-0 items-center gap-1 rounded-full bg-[#eef0ef] px-2.5 text-[11px] font-semibold text-ink-3" title={t('adminModules.lockedText', { module: name })}>
            <Lock size={11} strokeWidth={2.5} /> {t('adminModules.locked')}
          </span>
        ) : (
          <fieldset disabled={!canManage} className={cx('m-0 min-w-0 shrink-0 border-0 p-0', !canManage && 'opacity-60')}>
            <Toggle checked={!!m.enabled} onChange={(v) => onToggle(m, v)} label={t('adminModules.toggle', { module: name })} />
          </fieldset>
        )}
      </div>

      <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">{m.description}</p>
      <p className="mt-1 text-[11.5px] leading-snug text-ink-4">{locked ? t('adminModules.lockedText', { module: name }) : t(m.built ? 'adminModules.builtInText' : 'adminModules.separateText')}</p>

      <div className="mt-4 rounded-xl bg-white/80 px-3.5 py-3 ring-1 ring-black/[.04]">
        {s.licensed == null ? (
          <>
            <p className="text-[12px] font-bold text-ink-2">{t('adminModules.seats.unlimited')}</p>
            <p className="mt-0.5 text-[11.5px] text-ink-4">{t('adminModules.seats.unlimitedText', { count: s.used })}</p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="text-[12px] font-bold text-ink-2">{t('adminModules.seats.inUse')}</span>
              <span className="flex flex-wrap items-center justify-end gap-1.5 text-[13px]">
                <b className={cx('tabular-nums', s.over ? 'text-[#c43d3d]' : s.near ? 'text-[#b97c0c]' : 'text-ink')}>{fmt.number(s.used)}</b>
                <span className="text-ink-4">{t('adminModules.seats.of')}</span>
                {canManage ? <SeatsInput module={m} stats={s} onSave={(n) => onSeats(m, n)} /> : <b className="tabular-nums text-ink">{fmt.number(s.licensed)}</b>}
              </span>
            </div>
            <div className="mt-2.5 h-[8px] overflow-hidden rounded-full bg-[#e6eae8]">
              <motion.div className="h-full rounded-full" style={{ background: seatTone(s) }} initial={{ width: 0 }} animate={{ width: `${Math.min(100, s.pct)}%` }} transition={{ duration: 0.8, ease: EASE }} />
            </div>
            {s.near && (
              <p className={cx('mt-2 flex items-start gap-1.5 text-[11.5px] font-medium leading-snug', s.over ? 'text-[#c43d3d]' : 'text-[#9a6608]')}>
                <TriangleAlert size={13} className="mt-[1px] shrink-0" />
                {s.over ? t('adminModules.seats.over', { n: s.used - s.licensed }) : t('adminModules.seats.near', { pct: s.pct })}
              </p>
            )}
            {off && <p className="mt-2 text-[11.5px] text-ink-4">{t('adminModules.seats.disabledNote')}</p>}
          </>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink-4">
          <Users size={13} />
          {t('adminModules.people', { count: s.used })}
        </span>
        {canSeeUsers && (
          <button type="button" onClick={() => onPeople(m)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-ink shadow-chip transition hover:bg-soft">
            {t('adminModules.peopleLink')} <ArrowRight size={13} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </Card>
  );
}
