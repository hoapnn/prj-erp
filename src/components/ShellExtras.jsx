import { Eye, Lock, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useAccess, useStore, useUi } from '../store';
import { navItems } from './Sidebar';
import { Btn } from './ui';

/** Amber strip shown while an admin previews the app with someone else's access */
export function PreviewBanner() {
  const { t } = useI18n();
  const access = useAccess();
  const { dispatch } = useStore();
  const { toast } = useUi();
  if (!access.previewing) return null;
  const role = access.role('crm');
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-[#fdf1de] px-4 py-2 text-[12.5px] text-[#8a560c] sm:px-5">
      <Eye size={15} strokeWidth={2.4} className="shrink-0" />
      <b className="font-bold">{t('shell.preview.banner', { name: access.me.name })}</b>
      <span className="min-w-0 flex-1 text-[#8a560c]/80">{t('shell.preview.detail', { role: role ? role.name : t('common.noAccess'), scope: t(`common.scope.${access.scope}`).toLowerCase() })}</span>
      <button
        type="button"
        onClick={() => {
          dispatch({ type: 'session/viewAs', userId: null });
          toast(t('shell.preview.ended'));
        }}
        className="flex h-8 items-center gap-1.5 rounded-full bg-[#8a560c] px-3 text-[12px] font-semibold text-white hover:bg-[#6f4409]"
      >
        <X size={13} strokeWidth={2.6} /> {t('shell.preview.exit')}
      </button>
    </div>
  );
}

/** Shown instead of a page the current role can't open */
export function NoAccess({ page, module, onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const first = navItems('crm', access, t)[0] || navItems('admin', access, t)[0];
  const pageLabel = page.startsWith('admin') ? t('shell.appNames.admin') : t(`shell.nav.${page}`, {});
  return (
    <div className="grid min-h-full place-items-center px-6 py-16 text-center">
      <div className="max-w-[380px]">
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-soft text-ink-3">
          <Lock size={20} />
        </span>
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">{t('shell.noAccess.title')}</h2>
        <p className="mt-1.5 text-[13.5px] text-ink-3">{t('shell.noAccess.text', { module: t(`shell.appNames.${module === 'admin' ? 'admin' : 'crm'}`), page: pageLabel })}</p>
        {first && (
          <Btn className="mt-5" onClick={() => onNavigate(first.id)}>
            {t('shell.noAccess.go', { page: first.label })}
          </Btn>
        )}
      </div>
    </div>
  );
}
