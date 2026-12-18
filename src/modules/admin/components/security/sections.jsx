// The five sections of the Security page. Each writes its whole sub-object through erp/security.update.
import { Globe, LogOut, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { demoNow } from '../../../../platform/clock';
import { useUi } from '../../../../platform/store';
import { Avatar, Btn, Card, CardTitle, Modal, Pill, Segmented, Toggle, cx, inputCls } from '../../../../ui/ui';
import { ModuleTile, useDirectory } from '../common';
import { CURRENT_IP, MFA_POLICIES, cidrContains, isAdminUser, mfaReach, parseCidr } from './policy';
import { Ctl, Note, Row, selectCls } from './parts';

const PROVIDERS = ['google', 'entra', 'oidc', 'saml'];
const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const withCurrent = (list, v) => (v == null || list.includes(v) ? list : [...list, v].sort((a, b) => a - b));

/* ---------------- Single sign-on ---------------- */
export function SsoSection({ sso, ro, save }) {
  const { t } = useI18n();
  const { modules, rolesOf } = useDirectory();
  const [domain, setDomain] = useState(null); // draft while typing; saved on blur / Enter
  const set = (patch) => save('sso', { ...sso, ...patch });
  const provider = t(`adminSecurity.sso.providers.${sso.provider || 'google'}`);
  const domainDraft = domain ?? sso.domain ?? '';
  const domainBad = domain != null && !DOMAIN_RE.test(domain.trim());
  const commitDomain = () => {
    if (domain == null) return;
    const v = domain.trim().toLowerCase().replace(/^@/, '');
    if (!DOMAIN_RE.test(v)) return;
    if (v !== sso.domain) set({ domain: v });
    setDomain(null);
  };
  const off = !sso.enabled;
  const defaults = sso.defaultRoles || {};
  const provisionable = modules.filter((m) => m.id !== 'admin');

  return (
    <Card className="p-5">
      <CardTitle title={t('adminSecurity.sso.title')} subtitle={t('adminSecurity.sso.subtitle')} />
      <div className="mt-2">
        <Row title={t('adminSecurity.sso.enabled')} text={t('adminSecurity.sso.enabledText', { provider })}>
          <Ctl ro={ro}>
            <Toggle checked={!!sso.enabled} onChange={(v) => set(v ? { enabled: true } : { enabled: false, enforce: false })} label={t('adminSecurity.sso.enabled')} />
          </Ctl>
        </Row>
        <Row title={t('adminSecurity.sso.provider')} text={t('adminSecurity.sso.providerText')} dim={off}>
          <Ctl ro={ro || off} className="scroll-x -mx-1 -my-1.5 max-w-full overflow-x-auto px-1 py-1.5">
            <Segmented size="sm" value={sso.provider || 'google'} onChange={(v) => set({ provider: v })} className="bg-[#eef0ef]" options={PROVIDERS.map((p) => ({ value: p, label: t(`adminSecurity.sso.providers.${p}`) }))} />
          </Ctl>
        </Row>
        <Row title={t('adminSecurity.sso.domain')} text={t('adminSecurity.sso.domainText', { domain: sso.domain, provider })} dim={off}>
          <Ctl ro={ro || off} className="w-full sm:w-[240px]">
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[13.5px] font-semibold text-ink-4">@</span>
              <input
                value={domainDraft}
                onChange={(e) => setDomain(e.target.value)}
                onBlur={commitDomain}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitDomain();
                  if (e.key === 'Escape') setDomain(null);
                }}
                aria-label={t('adminSecurity.sso.domainLabel')}
                aria-invalid={domainBad || undefined}
                spellCheck={false}
                className={cx(inputCls, 'pl-8 font-semibold', domainBad && '!shadow-[0_0_0_2px_rgba(210,69,69,.55)]')}
              />
            </div>
            {domainBad && <p className="mt-1 text-[11.5px] font-medium text-[#c43d3d]">{t('adminSecurity.sso.domainInvalid')}</p>}
          </Ctl>
        </Row>
        <Row title={t('adminSecurity.sso.enforce')} text={t('adminSecurity.sso.enforceText')} dim={off}>
          <Ctl ro={ro || off}>
            <Toggle checked={!!sso.enforce} onChange={(v) => set({ enforce: v })} label={t('adminSecurity.sso.enforce')} />
          </Ctl>
          {sso.enforce && !off && (
            <Note tone="amber" className="w-full">
              {t('adminSecurity.sso.enforceWarning', { provider })}
            </Note>
          )}
        </Row>
        <Row title={t('adminSecurity.sso.autoProvision')} text={t('adminSecurity.sso.autoProvisionText', { domain: sso.domain })} dim={off}>
          <Ctl ro={ro || off}>
            <Toggle checked={!!sso.autoProvision} onChange={(v) => set({ autoProvision: v })} label={t('adminSecurity.sso.autoProvision')} />
          </Ctl>
        </Row>
        {sso.autoProvision && !off && (
          <div className="rounded-2xl bg-white/60 p-3.5 ring-1 ring-black/[.04]">
            <p className="text-[12.5px] font-semibold text-ink">{t('adminSecurity.sso.defaults')}</p>
            <p className="mt-0.5 text-[11.5px] text-ink-4">{t('adminSecurity.sso.defaultsText')}</p>
            <Ctl ro={ro} className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {provisionable.map((m) => (
                <label key={m.id} className={cx('flex items-center gap-2.5', !m.enabled && 'opacity-60')}>
                  <ModuleTile module={m.id} size={26} />
                  <span className="w-[92px] shrink-0 truncate text-[12.5px] font-semibold text-ink-2">{t(`admin.modules.${m.id}`)}</span>
                  <select
                    value={defaults[m.id] || ''}
                    onChange={(e) => {
                      const next = { ...defaults };
                      if (e.target.value) next[m.id] = e.target.value;
                      else delete next[m.id];
                      set({ defaultRoles: next });
                    }}
                    aria-label={`${t('adminSecurity.sso.defaults')}: ${t(`admin.modules.${m.id}`)}`}
                    className={cx(selectCls, 'min-w-0 flex-1')}
                  >
                    <option value="">{t('adminSecurity.sso.noAccess')}</option>
                    {rolesOf(m.id).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </Ctl>
          </div>
        )}
        {off && <Note className="mt-1">{t('adminSecurity.sso.offNote')}</Note>}
      </div>
    </Card>
  );
}

/* ---------------- Two-factor ---------------- */
export function MfaSection({ mfa, ro, save, onNavigate }) {
  const { t } = useI18n();
  const { users, roles } = useDirectory();
  const policy = mfa.policy || 'optional';
  const reach = mfaReach(policy, users, roles);
  const everyone = mfaReach('all', users, roles);
  const admins = users.filter((u) => u.status === 'active' && isAdminUser(u, roles)).length;
  return (
    <Card className="p-5">
      <CardTitle title={t('adminSecurity.mfa.title')} subtitle={t('adminSecurity.mfa.subtitle')} />
      <div className="mt-2">
        <Row title={t('adminSecurity.mfa.policy')} text={t('adminSecurity.mfa.adminsNote', { count: admins })}>
          <Ctl ro={ro} className="scroll-x -mx-1 -my-1.5 max-w-full overflow-x-auto px-1 py-1.5">
            <Segmented size="sm" value={policy} onChange={(v) => save('mfa', { ...mfa, policy: v })} className="bg-[#eef0ef]" options={MFA_POLICIES.map((p) => ({ value: p, label: t(`adminSecurity.mfa.policies.${p}`) }))} />
          </Ctl>
        </Row>
        <div className="space-y-2 pt-1">
          {policy === 'optional' ? (
            <Note>{t('adminSecurity.mfa.optionalNote', { count: everyone.blocked.length })}</Note>
          ) : reach.blocked.length ? (
            <Note
              tone="amber"
              action={
                <button type="button" onClick={() => onNavigate('admin-users', { filter: 'mfa-off' })} className="h-7 shrink-0 rounded-full bg-white/80 px-3 text-[12px] font-semibold text-[#8a5a06] shadow-chip hover:bg-white">
                  {t('adminSecurity.mfa.seeWho')}
                </button>
              }
            >
              <p className="font-semibold">{t('adminSecurity.mfa.blocked', { count: reach.blocked.length })}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {reach.blocked.slice(0, 8).map((u) => (
                  <span key={u.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/70 py-0.5 pl-0.5 pr-2 text-[11.5px] font-semibold text-ink-2">
                    <Avatar name={u.name} size={20} me={u.id === 'ava'} />
                    {u.name}
                  </span>
                ))}
                {reach.blocked.length > 8 && <span className="text-[11.5px] font-semibold">+{reach.blocked.length - 8}</span>}
              </div>
            </Note>
          ) : (
            <Note tone="green">{t('adminSecurity.mfa.allCovered', { count: reach.covered.length })}</Note>
          )}
          {policy !== 'all' && everyone.blocked.length > 0 && policy !== 'optional' && <p className="px-1 text-[12px] text-ink-4">{t('adminSecurity.mfa.everyoneHint', { count: everyone.blocked.length })}</p>}
        </div>
      </div>
    </Card>
  );
}

/* ---------------- Passwords ---------------- */
export function PasswordSection({ password, ro, save }) {
  const { t } = useI18n();
  const [len, setLen] = useState(null); // slider draft: saved when released so one drag is one change
  const set = (patch) => save('password', { ...password, ...patch });
  const value = len ?? password.minLength ?? 12;
  const commit = () => {
    if (len != null && len !== password.minLength) set({ minLength: len });
    setLen(null);
  };
  const min = 8;
  const max = 32;
  return (
    <Card className="p-5">
      <CardTitle title={t('adminSecurity.password.title')} subtitle={t('adminSecurity.password.subtitle')} />
      <div className="mt-2">
        <div className="border-b border-black/[.05] pb-4 pt-2">
          <div className="mb-2.5 flex items-center justify-between text-[13px]">
            <span id="pw-min" className="font-semibold text-ink">
              {t('adminSecurity.password.minLength')}
            </span>
            <span className="font-bold tabular-nums text-ink">{t('adminSecurity.password.minLengthValue', { n: value })}</span>
          </div>
          <Ctl ro={ro}>
            <input
              type="range"
              min={min}
              max={max}
              value={value}
              onChange={(e) => setLen(Number(e.target.value))}
              onPointerUp={commit}
              onKeyUp={commit}
              onBlur={commit}
              className="range w-full"
              style={{ '--p': `${((value - min) / (max - min)) * 100}%` }}
              aria-labelledby="pw-min"
              aria-valuetext={t('adminSecurity.password.minLengthValue', { n: value })}
            />
          </Ctl>
          <div className="mt-1 flex justify-between text-[11px] font-medium text-ink-4">
            <span>{min}</span>
            <span>{max}</span>
          </div>
        </div>
        <Row title={t('adminSecurity.password.number')} text={t('adminSecurity.password.numberText')}>
          <Ctl ro={ro}>
            <Toggle checked={!!password.requireNumber} onChange={(v) => set({ requireNumber: v })} label={t('adminSecurity.password.number')} />
          </Ctl>
        </Row>
        <Row title={t('adminSecurity.password.symbol')} text={t('adminSecurity.password.symbolText')}>
          <Ctl ro={ro}>
            <Toggle checked={!!password.requireSymbol} onChange={(v) => set({ requireSymbol: v })} label={t('adminSecurity.password.symbol')} />
          </Ctl>
        </Row>
        <Row title={t('adminSecurity.password.rotation')} text={t('adminSecurity.password.rotationText')}>
          <Ctl ro={ro}>
            <select value={password.rotationDays || 0} onChange={(e) => set({ rotationDays: Number(e.target.value) })} aria-label={t('adminSecurity.password.rotation')} className={selectCls}>
              {withCurrent([0, 90, 180], password.rotationDays || 0).map((d) => (
                <option key={d} value={d}>
                  {d ? t('adminSecurity.password.rotationOptions.days', { n: d }) : t('adminSecurity.password.rotationOptions.never')}
                </option>
              ))}
            </select>
          </Ctl>
        </Row>
        <Row title={t('adminSecurity.password.reuse')} text={t('adminSecurity.password.reuseText')}>
          <Ctl ro={ro}>
            <select value={password.reuseHistory || 0} onChange={(e) => set({ reuseHistory: Number(e.target.value) })} aria-label={t('adminSecurity.password.reuse')} className={selectCls}>
              {withCurrent([0, 3, 5, 10, 24], password.reuseHistory || 0).map((n) => (
                <option key={n} value={n}>
                  {n ? t('adminSecurity.password.reuseOptions.last', { n }) : t('adminSecurity.password.reuseOptions.off')}
                </option>
              ))}
            </select>
          </Ctl>
        </Row>
      </div>
    </Card>
  );
}

/* ---------------- Sessions ---------------- */
export function SessionSection({ session, ro, save }) {
  const { t, fmt } = useI18n();
  const { toast } = useUi();
  const [confirm, setConfirm] = useState(false);
  const set = (patch) => save('session', { ...session, ...patch });
  const minutes = (m) => (m < 60 ? t('adminSecurity.session.minutes', { count: m }) : m % 60 === 0 ? t('adminSecurity.session.hours', { count: m / 60 }) : t('adminSecurity.session.minutes', { count: m }));
  const hours = (h) => (h >= 24 && h % 24 === 0 ? t('adminSecurity.session.days', { count: h / 24 }) : t('adminSecurity.session.hours', { count: h }));
  return (
    <Card className="p-5">
      <CardTitle title={t('adminSecurity.session.title')} subtitle={t('adminSecurity.session.subtitle')} />
      <div className="mt-2">
        <Row title={t('adminSecurity.session.idle')} text={t('adminSecurity.session.idleText')}>
          <Ctl ro={ro}>
            <select value={session.idleMinutes} onChange={(e) => set({ idleMinutes: Number(e.target.value) })} aria-label={t('adminSecurity.session.idle')} className={selectCls}>
              {withCurrent([15, 30, 60, 240, 480], session.idleMinutes).map((m) => (
                <option key={m} value={m}>
                  {minutes(m)}
                </option>
              ))}
            </select>
          </Ctl>
        </Row>
        <Row title={t('adminSecurity.session.max')} text={t('adminSecurity.session.maxText')}>
          <Ctl ro={ro}>
            <select value={session.maxHours} onChange={(e) => set({ maxHours: Number(e.target.value) })} aria-label={t('adminSecurity.session.max')} className={selectCls}>
              {withCurrent([8, 12, 24, 168, 720], session.maxHours).map((h) => (
                <option key={h} value={h}>
                  {hours(h)}
                </option>
              ))}
            </select>
          </Ctl>
        </Row>
        <Row
          title={t('adminSecurity.session.signOutAll')}
          text={[t('adminSecurity.session.signOutAllText'), session.revokedAt ? t('adminSecurity.session.lastSignOut', { when: fmt.relative(session.revokedAt - demoNow()) }) : ''].filter(Boolean).join(' ')}
        >
          <Ctl ro={ro}>
            <Btn variant="soft" icon={LogOut} onClick={() => setConfirm(true)} className="text-[#c43d3d]">
              {t('adminSecurity.session.signOutAll')}
            </Btn>
          </Ctl>
        </Row>
      </div>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('adminSecurity.session.confirmTitle')}
        width={440}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setConfirm(false)}>
              {t('adminSecurity.session.keep')}
            </Btn>
            <Btn
              onClick={() => {
                set({ revokedAt: demoNow() });
                setConfirm(false);
                toast(t('adminSecurity.session.done'));
              }}
            >
              {t('adminSecurity.session.confirm')}
            </Btn>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed text-ink-3">{t('adminSecurity.session.confirmText')}</p>
      </Modal>
    </Card>
  );
}

/* ---------------- IP allowlist ---------------- */
export function IpSection({ ip, ro, save }) {
  const { t } = useI18n();
  const { toast } = useUi();
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const ranges = ip.ranges || [];
  const set = (patch) => save('ip', { ...ip, ...patch });
  const mine = ranges.find((r) => cidrContains(r, CURRENT_IP));
  const myRange = `${CURRENT_IP}/32`;
  const add = (value = draft) => {
    const p = parseCidr(value);
    if (!p) return setErr(t('adminSecurity.ip.invalid'));
    if (ranges.includes(p.normalized)) return setErr(t('adminSecurity.ip.duplicate', { range: p.normalized }));
    set({ ranges: [...ranges, p.normalized] });
    setDraft('');
    setErr('');
    if (p.changed && value.trim() !== CURRENT_IP) toast(t('adminSecurity.ip.normalized', { range: p.normalized }));
  };
  const addMine = !ro && (
    <button type="button" onClick={() => add(myRange)} className="h-7 shrink-0 rounded-full bg-white/85 px-3 text-[12px] font-semibold shadow-chip hover:bg-white">
      {t('adminSecurity.ip.addMine', { range: myRange })}
    </button>
  );
  return (
    <Card className="p-5">
      <CardTitle title={t('adminSecurity.ip.title')} subtitle={t('adminSecurity.ip.subtitle')} />
      <div className="mt-2">
        <Row title={t('adminSecurity.ip.enabled')} text={t('adminSecurity.ip.enabledText')}>
          <Ctl ro={ro}>
            <Toggle checked={!!ip.enabled} onChange={(v) => set({ enabled: v })} label={t('adminSecurity.ip.enabled')} />
          </Ctl>
        </Row>
        <div className="border-t border-black/[.05] pt-3.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-3">
            <Globe size={13} className="text-ink-4" />
            <span className="font-semibold text-ink-2">{t('adminSecurity.ip.yourIp')}</span>
            <code className="rounded-md bg-white px-1.5 py-0.5 text-[12px] font-semibold text-ink shadow-chip">{CURRENT_IP}</code>
            <span className={mine ? 'text-brand-700' : 'text-[#b97c0c]'}>{mine ? t('adminSecurity.ip.inside', { range: mine }) : t('adminSecurity.ip.outside')}</span>
          </p>
          {!mine && ip.enabled && (
            <Note tone="red" className="mt-3" action={addMine}>
              {t('adminSecurity.ip.lockout', { ip: CURRENT_IP })}
            </Note>
          )}
          {!mine && !ip.enabled && ranges.length > 0 && (
            <Note tone="amber" className="mt-3" action={addMine}>
              {t('adminSecurity.ip.lockoutOff', { ip: CURRENT_IP })}
            </Note>
          )}

          <p className="mb-2 mt-4 text-[12px] font-semibold text-ink-2">{t('adminSecurity.ip.rangesLabel')}</p>
          {ranges.length === 0 ? (
            <p className="rounded-xl bg-white/60 px-3 py-3 text-[12.5px] text-ink-4 ring-1 ring-black/[.04]">{t('adminSecurity.ip.empty')}</p>
          ) : (
            <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
              {ranges.map((r) => (
                <li key={r} className="flex min-h-[44px] items-center gap-2 rounded-xl bg-white/70 py-1.5 pl-3.5 pr-1.5 ring-1 ring-black/[.04]">
                  <code className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{r}</code>
                  {cidrContains(r, CURRENT_IP) && <Pill tone="green">{t('adminSecurity.ip.containsYou')}</Pill>}
                  {!ro && (
                    <button type="button" onClick={() => set({ ranges: ranges.filter((x) => x !== r) })} aria-label={t('adminSecurity.ip.remove', { range: r })} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-4 hover:bg-black/5 hover:text-[#c43d3d]">
                      <X size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!ro && (
            <form
              className="mt-3"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <div className="flex gap-2">
                <input
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (err) setErr('');
                  }}
                  placeholder={t('adminSecurity.ip.placeholder')}
                  aria-label={t('adminSecurity.ip.addLabel')}
                  aria-invalid={!!err || undefined}
                  aria-describedby={err ? 'ip-err' : undefined}
                  spellCheck={false}
                  inputMode="decimal"
                  className={cx(inputCls, 'max-w-[280px] font-mono', err && '!shadow-[0_0_0_2px_rgba(210,69,69,.55)]')}
                />
                <Btn type="submit" variant="dark" icon={Plus} className="!h-11" disabled={!draft.trim()}>
                  {t('adminSecurity.ip.add')}
                </Btn>
              </div>
              {err && (
                <p id="ip-err" role="alert" className="mt-1.5 text-[12px] font-medium text-[#c43d3d]">
                  {err}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </Card>
  );
}
