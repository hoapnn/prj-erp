import { ArrowRight, Check, Lock } from 'lucide-react';
import { MODULES } from '../data/erp';
import { useI18n } from '../i18n';
import { useAccess, useStore, useUi } from '../store';
import { cx } from './ui';

export const ADMIN_PAGES = ['admin', 'admin-users', 'admin-org', 'admin-roles', 'admin-modules', 'admin-security', 'admin-audit'];
export const appOf = (page) => (ADMIN_PAGES.includes(page) ? 'admin' : 'crm');
const ICONS = Object.fromEntries(MODULES.map((m) => [m.id, m.icon]));

/** Waffle menu listing every ERP module; CRM and Administration open here, the others are separate apps. */
export function AppSwitcherPanel({ page, onNavigate, onDone }) {
  const { t } = useI18n();
  const { fullState } = useStore();
  const access = useAccess();
  const { toast } = useUi();
  const current = appOf(page);
  const mods = fullState.erp.modules;

  const open = (m) => {
    const allowed = m.id === 'admin' ? !!access.role('admin') : !!access.role(m.id);
    if (!m.enabled || !allowed) return;
    onDone?.();
    if (m.id === 'crm') return onNavigate(current === 'crm' ? page : 'dashboard');
    if (m.id === 'admin') return onNavigate(current === 'admin' ? page : 'admin');
    toast(`${m.name} opens as its own app in Vạn Vật Số ERP — it isn’t part of this demo.`);
  };

  return (
    <div className="w-[min(340px,calc(100vw-24px))] p-1.5">
      <div className="px-2.5 pb-2 pt-1.5">
        <p className="text-[13px] font-bold text-ink">{t('shell.apps.title')}</p>
        <p className="text-[11.5px] text-ink-4">{t('shell.apps.subtitle')}</p>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {mods.map((m) => {
          const Icon = ICONS[m.id];
          const allowed = m.id === 'admin' ? !!access.role('admin') : !!access.role(m.id);
          const usable = m.enabled && allowed;
          const isCurrent = m.id === current;
          const note = isCurrent ? t('shell.apps.current') : !m.enabled ? t('shell.apps.disabled') : !allowed ? t('shell.apps.noAccess') : !m.built ? t('shell.apps.separate') : null;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => open(m)}
              disabled={!usable}
              aria-current={isCurrent ? 'true' : undefined}
              className={cx('relative flex min-h-[92px] flex-col items-center justify-start gap-1.5 rounded-2xl px-1.5 pb-2 pt-3 text-center transition', isCurrent ? 'bg-brand-50 ring-1 ring-brand-200' : usable ? 'hover:bg-soft' : 'cursor-not-allowed opacity-50')}
            >
              <span className="grid h-10 w-10 place-items-center rounded-[12px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_6px_14px_-8px_rgba(0,0,0,.5)]" style={{ background: `linear-gradient(160deg, ${m.color}, color-mix(in srgb, ${m.color} 72%, black))` }}>
                {Icon && <Icon size={18} strokeWidth={2.1} />}
              </span>
              <span className="text-[11.5px] font-semibold leading-tight text-ink">{m.name}</span>
              {note && (
                <span className={cx('flex items-center gap-0.5 text-[10px] font-medium', isCurrent ? 'text-brand-700' : 'text-ink-4')}>
                  {isCurrent ? <Check size={10} strokeWidth={3} /> : !usable ? <Lock size={9} strokeWidth={2.6} /> : null}
                  {note}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {access.can('admin', 'modules', 'view') && (
        <button
          type="button"
          onClick={() => {
            onDone?.();
            onNavigate('admin-modules');
          }}
          className="mt-1.5 flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[12px] font-semibold text-brand-700 hover:bg-brand-50"
        >
          {t('shell.apps.manage')} <ArrowRight size={13} />
        </button>
      )}
    </div>
  );
}
