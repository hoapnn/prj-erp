import { ArrowLeft, ArrowRight, Compass, Eye, Lock, PowerOff, ServerCog, X } from 'lucide-react';
import '../platform/shellMessages';
import { useI18n } from '../platform/i18n';
import { getModule } from '../platform/registry';
import { useAccess, useStore, useUi } from '../platform/store';
import { navItems } from './Sidebar';
import { Btn } from '../ui/ui';

/** Amber strip shown while an admin previews the app with someone else's access */
export function PreviewBanner({ module }) {
  const { t } = useI18n();
  const access = useAccess();
  const { dispatch } = useStore();
  const { toast } = useUi();
  if (!access.previewing) return null;
  const mod = module && module !== 'shell' ? module : 'crm';
  const role = access.role(mod);
  const { scope } = access.scopeFor(mod);
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-[#fdf1de] px-4 py-2 text-[12.5px] text-[#8a560c] sm:px-5">
      <Eye size={15} strokeWidth={2.4} className="shrink-0" />
      <b className="font-bold">{t('shell.preview.banner', { name: access.me.name })}</b>
      <span className="min-w-0 flex-1 text-[#8a560c]/80">{t('shell.preview.detail', { role: role ? role.name : t('common.noAccess'), scope: t(`common.scope.${scope}`).toLowerCase() })}</span>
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

/** Dark strip shown while a Vạn Vật Số operator works inside a customer's organization */
export function OperatorBanner({ onNavigate }) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const access = useAccess();
  if (!access.operating) return null;
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-[#1d2638] px-4 py-2 text-[12.5px] text-white/80 sm:px-5">
      <ServerCog size={15} strokeWidth={2.2} className="shrink-0 text-[#9fb4ff]" />
      <b className="font-bold text-white">{t('shell.operator.banner', { tenant: state.tenant.name })}</b>
      <span className="min-w-0 flex-1">{t('shell.operator.detail', { name: access.real.name })}</span>
      <button
        type="button"
        onClick={() => {
          dispatch({ type: 'session/stopOperate' });
          onNavigate('console');
        }}
        className="flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[12px] font-semibold text-white hover:bg-white/20"
      >
        <ArrowLeft size={13} strokeWidth={2.6} /> {t('shell.operator.back')}
      </button>
    </div>
  );
}

/** Red strip while the organization is suspended for an unpaid invoice: everything is read-only until it's paid */
export function SuspendedBanner({ onNavigate }) {
  const { t } = useI18n();
  const { state } = useStore();
  const access = useAccess();
  if (!access.readOnly) return null;
  return (
    <div role="status" data-banner="suspended" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-[#fdecea] px-4 py-2 text-[12.5px] text-[#a2322a] sm:px-5">
      <Lock size={15} strokeWidth={2.4} className="shrink-0" />
      <b className="font-bold">{t('shell.suspended.banner')}</b>
      <span className="min-w-0 flex-1 text-[#a2322a]/85">{t('shell.suspended.detail', { reason: state.tenant.suspendedReason || '' })}</span>
      {access.can('admin', 'modules', 'view') && (
        <button type="button" onClick={() => onNavigate('admin-billing')} className="flex h-8 items-center gap-1.5 rounded-full bg-[#a2322a] px-3 text-[12px] font-semibold text-white hover:bg-[#86271f]">
          {t('shell.suspended.pay')} <ArrowRight size={13} strokeWidth={2.6} />
        </button>
      )}
    </div>
  );
}

/** Shown instead of a page the current role can't open */
export function NoAccess({ page, module, onNavigate }) {
  const { t } = useI18n();
  const { state } = useStore();
  const access = useAccess();
  const mod = getModule(module);
  const first = navItems(mod, access, t, state.session.tenantId)[0];
  const item = mod?.nav.find((n) => n.id === page);
  const pageLabel = item ? t(item.label) : mod?.name || page;
  return (
    <div className="grid min-h-full place-items-center px-6 py-16 text-center">
      <div className="max-w-[380px]">
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-soft text-ink-3">
          <Lock size={20} />
        </span>
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">{t('shell.noAccess.title')}</h2>
        <p className="mt-1.5 text-[13.5px] text-ink-3">{t('shell.noAccess.text', { module: mod?.name || module, page: pageLabel })}</p>
        <Btn className="mt-5" onClick={() => onNavigate(first ? first.id : 'home')}>
          {first ? t('shell.noAccess.go', { page: first.label }) : t('shell.noAccess.home')}
        </Btn>
      </div>
    </div>
  );
}

const Centered = ({ icon: Icon, title, text, children }) => (
  <div className="grid min-h-full place-items-center px-6 py-16 text-center">
    <div className="max-w-[400px]">
      <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-soft text-ink-3">
        <Icon size={20} />
      </span>
      <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">{title}</h2>
      <p className="mt-1.5 break-words text-[13.5px] text-ink-3">{text}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  </div>
);

/** 404: the address names no page (typed by hand, an old link, a module that is gone) */
export function NotFound({ recordId, onNavigate }) {
  const { t } = useI18n();
  return (
    <div data-screen="notfound">
      <Centered icon={Compass} title={t('shell.notFound.title')} text={t('shell.notFound.text', { path: `#/${recordId || ''}` })}>
        <Btn variant="soft" onClick={() => window.history.back()}>{t('shell.notFound.back')}</Btn>
        <Btn onClick={() => onNavigate('home')}>{t('shell.notFound.home')}</Btn>
      </Centered>
    </div>
  );
}

/** A module the person cannot open at all: not in the plan, switched off, or no role in it */
export function ModuleOff({ module, page, onNavigate }) {
  const { t } = useI18n();
  const { state } = useStore();
  const mod = getModule(module);
  const row = state.erp.modules.find((m) => m.id === module);
  const kind = row && !row.licensed ? 'notLicensed' : row && !row.enabled ? 'disabled' : 'noRole';
  if (kind === 'noRole') return <NoAccess page={page} module={module} onNavigate={onNavigate} />; // switched on, but this person has no role in it
  return (
    <div data-screen="module-off" data-kind={kind}>
      <Centered icon={PowerOff} title={t(`shell.moduleOff.${kind}Title`)} text={t(`shell.moduleOff.${kind}Text`, { module: mod?.name || module })}>
        <Btn onClick={() => onNavigate('home')}>{t('shell.moduleOff.home')}</Btn>
      </Centered>
    </div>
  );
}
