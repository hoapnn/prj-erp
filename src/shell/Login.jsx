// Demo sign-in: pick an organization and a sample person. Real sign-in (Google, Microsoft) comes later.
import { ArrowRight, Building2, Lock, ServerCog } from 'lucide-react';
import { useEffect, useState } from 'react';
import logoUrl from '../assets/brand/logo-128.webp';
import { realSignIn } from '../platform/api';
import { MODULES } from '../platform/data/erp';
import { PLANS } from '../platform/data/tenants';
import { useI18n } from '../platform/i18n';
import { getModule } from '../platform/registry';
import { useStore } from '../platform/store';
import { useColorScheme } from '../platform/scheme';
import { applyTheme } from '../platform/themes';
import { Avatar, Pill, cx } from '../ui/ui';
import AuthForms, { resetParams } from './AuthForms';

const MOD = Object.fromEntries(MODULES.map((m) => [m.id, m]));

export default function Login() {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const link = resetParams();
  const [tenantId, setTenantId] = useState(link?.tenant && state.tenants.some((x) => x.id === link.tenant) ? link.tenant : state.session.tenantId);
  const { scheme } = useColorScheme();
  useEffect(() => applyTheme('indigo'), [scheme]);
  const tenant = state.tenants.find((x) => x.id === tenantId) || state.tenants[0];
  const erp = state.data[tenant.id];
  const suspended = tenant.status === 'suspended';
  const people = erp.users.filter((u) => u.status !== 'suspended').sort((a, b) => (a.status === 'invited') - (b.status === 'invited'));
  const roleName = (id) => erp.roles.find((r) => r.id === id)?.name;
  const real = realSignIn(tenant.id);
  // real sign-in: the server vouches for the person; the workspace (browser store) is matched by login code
  const signedInReal = (user) => {
    if (!erp.users.some((u) => u.id === user.code)) return false;
    signIn({ id: user.code });
    return true;
  };
  const signIn = (u) => {
    dispatch({ type: 'session/login', tenantId: tenant.id, userId: u.id });
    try {
      if (/^#\/?login/.test(window.location.hash)) window.history.replaceState(null, '', '#/home');
    } catch {
      /* sandboxed frame */
    }
  };

  return (
    <div className="app-bg fixed inset-0 overflow-y-auto p-3 md:p-[10px]">
      <div className="app-frame mx-auto flex min-h-full w-full flex-col items-center justify-center rounded-[30px] px-4 py-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_10px_24px_-8px_rgba(0,0,0,.55)]" style={{ background: 'radial-gradient(circle at 32% 24%, #ffffff, #eef3f1 60%, #dfe7e3)' }}>
            <img src={logoUrl} alt="" width={44} height={44} className="h-11 w-11 object-contain" />
          </span>
          <h1 className="mt-3 text-[24px] font-bold tracking-[-0.02em] text-white">{t('login.title')}</h1>
          <p className="text-[13px] text-white/60">{t('login.subtitle')}</p>
        </div>

        <div className="w-full max-w-[760px] overflow-hidden rounded-[26px] bg-panel shadow-[0_30px_60px_-24px_rgba(0,0,0,.7)] md:grid md:grid-cols-[240px_1fr]">
          {/* organizations */}
          <div className="border-b border-black/[.05] bg-soft/60 p-3 md:border-b-0 md:border-r">
            <p className="px-2 pb-2 pt-1 text-[11px] font-bold uppercase tracking-wide text-ink-4">{t('login.organization')}</p>
            <div className="flex gap-1.5 overflow-x-auto md:flex-col md:overflow-visible">
              {state.tenants.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => setTenantId(x.id)}
                  aria-pressed={x.id === tenant.id}
                  className={cx('flex min-w-[180px] items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left transition md:min-w-0', x.id === tenant.id ? 'bg-white shadow-chip' : 'hover:bg-white/70')}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <Building2 size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-ink">{x.name}</span>
                    <span className="block truncate text-[11px] text-ink-4">
                      {PLANS[x.plan]?.name}
                      {x.status !== 'active' && ` · ${t(`login.status.${x.status}`)}`}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* people */}
          <div className="p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2 px-1 pb-2">
              <p className="text-[13px] font-bold text-ink">{t('login.choose', { org: tenant.name })}</p>
              {tenant.status === 'trial' && <Pill tone="amber">{t('login.trialEnds', { date: tenant.trialEnds })}</Pill>}
            </div>
            {suspended && (
              <div className="mb-2 rounded-2xl bg-[#fdf1de] px-4 py-3 text-[13px] text-[#8a560c]" data-login="suspended">
                <p className="flex items-center gap-2 font-bold">
                  <Lock size={15} /> {t('login.suspendedTitle')}
                </p>
                <p className="mt-1 text-[12.5px]">{t('login.suspendedText', { reason: tenant.suspendedReason || '' })}</p>
              </div>
            )}
            {real && !suspended && <AuthForms tenant={tenant.id} onSignedIn={signedInReal} showDemoHint={tenant.id === 'vvs'} />}
            {!real && (
              <div className="max-h-[min(440px,56vh)] space-y-1 overflow-y-auto pr-1">
                {people.map((u) => {
                  const op = tenant.id === 'vvs' && state.vvs.operators.find((o) => o.userId === u.id);
                  const mods = Object.entries(u.access || {}).filter(([m, r]) => r && MOD[m] && getModule(m) && erp.modules.find((x) => x.id === m)?.enabled);
                  const invited = u.status === 'invited';
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={invited}
                      onClick={() => signIn(u)}
                      className={cx('group flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition', invited ? 'cursor-not-allowed opacity-50' : 'hover:bg-soft')}
                    >
                      <Avatar name={u.name} size={38} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-ink">{u.name}</span>
                          {op && (
                            <span className="flex items-center gap-0.5 rounded-full bg-[#1d2638] px-1.5 py-[1px] text-[10px] font-bold text-white">
                              <ServerCog size={10} /> {t('login.operator')}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[11.5px] text-ink-4">
                          {u.title}
                          {invited ? ` · ${t('login.invited')}` : mods.length ? ` · ${mods.map(([m, r]) => `${MOD[m].name}: ${roleName(r) || r}`).join(', ')}` : ''}
                        </span>
                      </span>
                      {!invited && <ArrowRight size={15} className="shrink-0 text-ink-4 transition group-hover:translate-x-0.5 group-hover:text-ink" />}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-3 grid gap-2 border-t border-black/[.05] pt-3 sm:grid-cols-2">
              {['google', 'microsoft'].map((p) => (
                <button key={p} type="button" disabled className="flex h-10 cursor-not-allowed items-center justify-center gap-2 rounded-full bg-soft text-[12px] font-semibold text-ink-4" title={t('login.ssoSoon')}>
                  {t(`login.sso.${p}`)} · {t('login.soon')}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-4 max-w-[520px] text-center text-[11.5px] text-white/45">{t('login.note')}</p>
      </div>
    </div>
  );
}
