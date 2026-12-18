// "Your account": the person's own profile, preferences, security and access, kept at the identity level
// (one place for every module, like a Google Account).
import { KeyRound, LayoutGrid, Settings2, ShieldCheck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { realSignIn } from '../platform/api';
import ServerSecurity from '../platform/auth/ServerSecurity';
import { MODULES } from '../platform/data/erp';
import { deptPath } from '../platform/access';
import { LOCALES, isSelectable } from '../platform/i18n/config';
import { useI18n } from '../platform/i18n';
import { givenName } from '../platform/people';
import { useColorScheme } from '../platform/scheme';
import { getModule } from '../platform/registry';
import { useAccess, useStore, useUi } from '../platform/store';
import { Avatar, Btn, Card, Field, PageHeader, Pill, Segmented, cx, inputCls } from '../ui/ui';

const ICON = Object.fromEntries(MODULES.map((m) => [m.id, m.icon]));
const TABS = [
  { id: 'profile', icon: UserRound },
  { id: 'preferences', icon: Settings2 },
  { id: 'security', icon: ShieldCheck },
  { id: 'access', icon: KeyRound },
];

const Row = ({ label, children }) => (
  <div className="flex flex-col gap-0.5 border-b border-black/[.05] py-3 last:border-0 sm:flex-row sm:items-center sm:gap-4">
    <span className="w-[180px] shrink-0 text-[12px] font-semibold text-ink-4">{label}</span>
    <span className="min-w-0 flex-1 text-[13.5px] text-ink">{children}</span>
  </div>
);

export default function Account({ params }) {
  const { t, locale, setLocale } = useI18n();
  const scheme = useColorScheme();
  const { state, dispatch } = useStore();
  const access = useAccess();
  const { toast } = useUi();
  const [tab, setTab] = useState(params?.tab || 'profile');
  const me = access.real;
  const { erp, prefs } = state;
  const [nick, setNick] = useState(me.nick || '');
  const manager = erp.users.find((u) => u.id === me.manager);
  const dept = deptPath(me.dept, erp.departments).map((d) => d.name).join(' › ');
  const setPref = (patch) => {
    dispatch({ type: 'prefs/set', patch });
    toast(t('account.saved'));
  };
  const usable = erp.modules.filter((m) => m.enabled && access.role(m.id) && getModule(m.id));

  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-14 pt-2 sm:px-6">
      <PageHeader eyebrow={state.tenant.name} title={t('account.title')} subtitle={t('account.subtitle')} />
      <div className="mt-5 grid gap-5 md:grid-cols-[220px_1fr]">
        <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label={t('account.title')}>
          {TABS.map((x) => (
            <button key={x.id} type="button" onClick={() => setTab(x.id)} aria-current={tab === x.id ? 'page' : undefined} className={cx('flex shrink-0 items-center gap-2.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition', tab === x.id ? 'bg-brand-50 text-brand-800' : 'text-ink-3 hover:bg-soft hover:text-ink')}>
              <x.icon size={15} /> {t(`account.tabs.${x.id}`)}
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-4">
          {tab === 'profile' && (
            <Card className="p-5">
              <div className="flex items-center gap-4 pb-3">
                <Avatar name={me.name} size={64} me className="text-[20px]" />
                <div className="min-w-0">
                  <p className="text-[18px] font-bold text-ink">{me.name}</p>
                  <p className="text-[12.5px] text-ink-3">{me.email}</p>
                </div>
              </div>
              <Row label={t('account.profile.nick')}>
                <form
                  className="flex max-w-[360px] gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    dispatch({ type: 'erp/user.update', id: me.id, patch: { nick: nick.trim() || undefined } });
                    toast(t('account.saved'));
                  }}
                >
                  <input aria-label={t('account.profile.nick')} value={nick} onChange={(e) => setNick(e.target.value)} placeholder={givenName(me.name)} className={inputCls} />
                  <Btn type="submit" variant="soft" disabled={(nick.trim() || undefined) === me.nick}>
                    {t('account.save')}
                  </Btn>
                </form>
                <span className="mt-1 block text-[11.5px] text-ink-4">{t('account.profile.nickHint')}</span>
              </Row>
              <Row label={t('account.profile.title')}>{me.title || '—'}</Row>
              <Row label={t('account.profile.department')}>{dept || '—'}</Row>
              <Row label={t('account.profile.manager')}>{manager ? manager.name : '—'}</Row>
              <Row label={t('account.profile.location')}>{me.location || '—'}</Row>
              <p className="pt-3 text-[11.5px] text-ink-4">{t('account.profile.managed')}</p>
            </Card>
          )}

          {tab === 'preferences' && (
            <Card className="p-5">
              <Field label={t('account.prefs.language')} hint={LOCALES.some((l) => !l.ready) ? t('account.prefs.languageSoon') : null}>
                <select aria-label={t('account.prefs.language')} value={locale} onChange={(e) => { setLocale(e.target.value); setPref({ language: e.target.value }); }} className={inputCls}>
                  {LOCALES.map((l) => (
                    <option key={l.code} value={l.code} disabled={!isSelectable(l.code)}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="mt-4">
                <Field label={t('account.prefs.appearance')}>
                  <Segmented options={[{ value: 'light', label: t('account.prefs.themeLight') }, { value: 'dark', label: t('account.prefs.themeDark') }, { value: 'system', label: t('account.prefs.themeSystem') }]} value={scheme.mode} onChange={scheme.setMode} />
                </Field>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label={t('account.prefs.timeFormat')}>
                  <Segmented options={[{ value: '12h', label: '1:30 PM' }, { value: '24h', label: '13:30' }]} value={prefs.timeFormat} onChange={(v) => setPref({ timeFormat: v })} />
                </Field>
                <Field label={t('account.prefs.weekStart')}>
                  <Segmented options={[{ value: 'mon', label: t('account.prefs.monday') }, { value: 'sun', label: t('account.prefs.sunday') }]} value={prefs.weekStart} onChange={(v) => setPref({ weekStart: v })} />
                </Field>
              </div>
              <div className="mt-4">
                <Field label={t('account.prefs.start')} hint={t('account.prefs.startHint')}>
                  <select aria-label={t('account.prefs.start')} value={prefs.startModule || ''} onChange={(e) => setPref({ startModule: e.target.value || null })} className={inputCls}>
                    <option value="">{t('shell.page.home')}</option>
                    {usable.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </Card>
          )}

          {tab === 'security' && (
            <Card className="p-5">
              <Row label={t('account.security.mfa')}>
                <span className="flex flex-wrap items-center gap-2">
                  <Pill tone={me.mfa ? 'green' : 'amber'}>{me.mfa ? t('account.security.on') : t('account.security.off')}</Pill>
                  {!me.mfa && (
                    <Btn
                      variant="soft"
                      onClick={() => {
                        dispatch({ type: 'erp/user.update', id: me.id, patch: { mfa: true } });
                        toast(t('account.security.mfaOn'));
                      }}
                    >
                      {t('account.security.turnOn')}
                    </Btn>
                  )}
                </span>
              </Row>
              <Row label={t('account.security.password')}>{erp.security.sso?.enabled ? t('account.security.sso', { provider: erp.security.sso.provider }) : t('account.security.passwordPolicy', { n: erp.security.password.minLength })}</Row>
              <Row label={t('account.security.sessions')}>
                <span className="block">{t('account.security.thisDevice')}</span>
                <Btn variant="soft" className="mt-2" onClick={() => toast(t('account.security.signedOutOthers'))}>
                  {t('account.security.signOutOthers')}
                </Btn>
              </Row>
            </Card>
          )}
          {tab === 'security' && realSignIn(state.session.tenantId) && <ServerSecurity />}

          {tab === 'access' && (
            <Card className="p-5">
              <p className="pb-2 text-[12.5px] text-ink-3">{t('account.access.text')}</p>
              {erp.modules
                .filter((m) => m.licensed)
                .map((m) => {
                  const Icon = ICON[m.id] || LayoutGrid;
                  const role = access.real.status === 'suspended' ? null : erp.roles.find((r) => r.id === me.access?.[m.id]);
                  return (
                    <div key={m.id} className="flex items-center gap-3 border-b border-black/[.05] py-2.5 last:border-0">
                      <span className="grid h-8 w-8 place-items-center rounded-[10px] text-white" style={{ background: m.color }}>
                        <Icon size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-ink">{m.name}</span>
                        <span className="block text-[11.5px] text-ink-4">{role ? `${role.name} · ${t(`common.scope.${role.scope}`)}` : t('common.noAccess')}</span>
                      </span>
                      {!m.enabled && <Pill>{t('shell.apps.disabled')}</Pill>}
                    </div>
                  );
                })}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
