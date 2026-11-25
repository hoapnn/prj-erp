import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { TODAY_ISO } from '../../../../platform/format';
import { demoNow } from '../../../../platform/clock';
import { useStore, useUi } from '../../../../platform/store';
import { Btn, Field, Modal, cx, inputCls } from '../../../../ui/ui';
import { ModuleTile, useAdminCan, useDirectory } from '../common';
import { DeptOptions } from '../org/deptUtils';
import { Note } from './shared';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PRESETS = {
  sales: { crm: 'sales-rep' },
  support: { crm: 'support-agent' },
  finance: { finance: 'finance-member' },
  employee: {},
};
const same = (a, b) => {
  const ka = Object.keys(a).filter((k) => a[k]);
  const kb = Object.keys(b).filter((k) => b[k]);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
};
/** "an.nguyen" → "An Nguyen" */
const nameFromEmail = (email) =>
  email
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(' ');

export default function InviteModal({ open, onClose, defaultDept }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const can = useAdminCan();
  const { users, departments, modules, rolesOf, roleById, security, org, deptById } = useDirectory();
  const domain = security?.sso?.domain || org.domain || 'vanvatso.vn';
  const defaults = useMemo(() => ({ ...(security?.sso?.defaultRoles || { hr: 'hr-self', docs: 'docs-member' }) }), [security]);

  const blank = () => ({ emails: [], draft: '', guest: false, name: '', title: '', dept: defaultDept || '', manager: '', managerTouched: false, access: { ...defaults }, tried: false });
  const [f, setF] = useState(blank);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const inputRef = useRef(null);
  useEffect(() => {
    if (open) setF(blank());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const known = useMemo(() => new Set(users.map((u) => u.email.toLowerCase())), [users]);
  const check = (email, guest = f.guest) => {
    if (!EMAIL_RE.test(email)) return t('adminUsers.invite.errors.format');
    if (known.has(email)) return t('adminUsers.invite.errors.exists');
    if (!guest && !email.endsWith(`@${domain}`)) return t('adminUsers.invite.errors.domain', { domain });
    return null;
  };
  const addEmails = (raw) => {
    const parts = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase().replace(/^<|>$/g, ''))
      .filter(Boolean);
    if (!parts.length) return f.emails;
    const next = [...f.emails];
    for (const p of parts) if (!next.includes(p)) next.push(p);
    return next;
  };
  const commitDraft = () => {
    if (!f.draft.trim()) return;
    set({ emails: addEmails(f.draft), draft: '' });
  };

  const emails = f.draft.trim() ? addEmails(f.draft) : f.emails;
  const errors = emails.map((e) => check(e));
  const valid = emails.length > 0 && errors.every((e) => !e) && !!f.dept;
  const single = emails.length === 1;

  const manageable = modules.filter((m) => m.enabled && (m.id !== 'admin' || can('roles', 'edit')));
  const presetOn = (k) => same(f.access, { ...defaults, ...PRESETS[k] });
  const applyPreset = (k) => set({ access: { ...defaults, ...PRESETS[k] } });

  const crm = modules.find((m) => m.id === 'crm');
  const crmUsed = users.filter((u) => u.access?.crm && u.status !== 'suspended').length;
  const crmLeft = crm?.seats ? crm.seats - crmUsed : Infinity;
  const crmNeed = f.access.crm ? Math.max(1, emails.length) : 0;

  const setDept = (dept) => {
    const head = deptById[dept]?.head;
    set({ dept, ...(f.managerTouched ? {} : { manager: head && users.some((u) => u.id === head && u.status === 'active') ? head : '' }) });
  };

  const submit = () => {
    set({ tried: true });
    if (!valid) return;
    const now = demoNow();
    const access = Object.fromEntries(Object.entries(f.access).filter(([, v]) => v));
    const location = deptById[f.dept]?.location || '';
    emails.forEach((email, i) => {
      dispatch({
        type: 'erp/user.add',
        user: {
          id: `u-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}${i}`,
          name: (single && f.name.trim()) || nameFromEmail(email),
          email,
          title: f.title.trim(),
          dept: f.dept,
          manager: f.manager || null,
          location,
          joined: TODAY_ISO,
          invitedAt: now,
          ...(f.guest || !email.endsWith(`@${domain}`) ? { guest: true } : {}),
          access,
        },
      });
    });
    toast(t('adminUsers.toast.invited', { count: emails.length }));
    onClose();
  };

  const activeManagers = useMemo(() => users.filter((u) => u.status === 'active').sort((a, b) => a.name.localeCompare(b.name)), [users]);
  const defaultsLabel = Object.entries(defaults)
    .map(([m, r]) => `${t(`admin.modules.${m}`)} · ${roleById[r]?.name || r}`)
    .join(', ');

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={600}
      title={t('adminUsers.invite.title')}
      subtitle={t('adminUsers.invite.subtitle')}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('adminUsers.invite.cancel')}
          </Btn>
          <Btn onClick={submit} disabled={f.tried && !valid}>
            {t('adminUsers.invite.send', { count: Math.max(1, emails.length) })}
          </Btn>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span id="inv-emails" className="mb-1.5 block text-[12px] font-semibold text-ink-2">
            {t('adminUsers.invite.emails')}
          </span>
          <div
            onClick={() => inputRef.current?.focus()}
            className={cx(
              'flex min-h-11 w-full cursor-text flex-wrap items-center gap-1.5 rounded-xl bg-white px-2 py-1.5 shadow-chip transition focus-within:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)]',
              f.tried && !emails.length && 'shadow-[0_0_0_2px_rgba(210,69,69,.45)]',
            )}
          >
            {f.emails.map((e) => {
              const err = check(e);
              return (
                <span key={e} title={err || e} className={cx('inline-flex max-w-full items-center gap-1 rounded-full py-1 pl-2.5 pr-1 text-[12px] font-semibold', err ? 'bg-[#fdecec] text-[#b23a3a] ring-1 ring-[#f2c4c4]' : 'bg-brand-50 text-brand-800')}>
                  <span className="truncate">{e}</span>
                  <button
                    type="button"
                    aria-label={t('adminUsers.invite.removeEmail', { email: e })}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      set({ emails: f.emails.filter((x) => x !== e) });
                    }}
                    className="grid h-5 w-5 place-items-center rounded-full hover:bg-black/10"
                  >
                    <X size={11} strokeWidth={2.6} />
                  </button>
                </span>
              );
            })}
            <input
              ref={inputRef}
              aria-labelledby="inv-emails"
              type="text"
              inputMode="email"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              value={f.draft}
              placeholder={f.emails.length ? '' : t('adminUsers.invite.emailsPlaceholder', { domain })}
              onChange={(e) => {
                const v = e.target.value;
                if (/[\s,;]/.test(v)) set({ emails: addEmails(v), draft: '' });
                else set({ draft: v });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitDraft();
                } else if (e.key === 'Backspace' && !f.draft && f.emails.length) set({ emails: f.emails.slice(0, -1) });
              }}
              onBlur={commitDraft}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                if (/[\s,;]/.test(text.trim())) {
                  e.preventDefault();
                  set({ emails: addEmails(`${f.draft} ${text}`), draft: '' });
                }
              }}
              className="h-8 min-w-[160px] flex-1 bg-transparent px-1.5 text-[16px] text-ink outline-none placeholder:text-ink-4 sm:text-[13.5px]"
            />
          </div>
          {(() => {
            const firstErr = f.emails.map((e) => check(e)).find(Boolean);
            if (firstErr) return <span className="mt-1 block text-[11.5px] font-medium text-[#c43d3d]">{firstErr}</span>;
            if (f.tried && !emails.length) return <span className="mt-1 block text-[11.5px] font-medium text-[#c43d3d]">{t('adminUsers.invite.errors.none')}</span>;
            return <span className="mt-1 block text-[11.5px] text-ink-4">{t('adminUsers.invite.emailsHint')}</span>;
          })()}
          <label className="mt-2.5 flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" className="task-check mt-px" checked={f.guest} onChange={(e) => set({ guest: e.target.checked })} />
            <span>
              <span className="block text-[12.5px] font-semibold text-ink">{t('adminUsers.invite.guest')}</span>
              <span className="block text-[11.5px] text-ink-4">{t('adminUsers.invite.guestHint', { domain })}</span>
            </span>
          </label>
        </div>

        {single && (
          <Field label={t('adminUsers.invite.name')} hint={t('adminUsers.invite.nameHint')}>
            <input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('adminUsers.invite.namePlaceholder')} className={inputCls} />
          </Field>
        )}
        <Field label={t('adminUsers.invite.jobTitle')}>
          <input value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder={t('adminUsers.invite.jobTitlePlaceholder')} className={inputCls} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('adminUsers.invite.dept')}>
            <select aria-invalid={f.tried && !f.dept} value={f.dept} onChange={(e) => setDept(e.target.value)} className={cx(inputCls, f.tried && !f.dept && 'shadow-[0_0_0_2px_rgba(210,69,69,.45)]', !f.dept && 'text-ink-4')}>
              <option value="" disabled>
                {t('adminUsers.invite.chooseDept')}
              </option>
              <DeptOptions departments={departments} selected={f.dept} />
            </select>
            {f.tried && !f.dept && <span className="mt-1 block text-[11.5px] font-medium text-[#c43d3d]">{t('adminUsers.invite.errors.dept')}</span>}
          </Field>
          <Field label={t('adminUsers.invite.manager')}>
            <select value={f.manager} onChange={(e) => set({ manager: e.target.value, managerTouched: true })} className={inputCls}>
              <option value="">{t('adminUsers.invite.noManager')}</option>
              {activeManagers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-ink-2">{t('adminUsers.invite.access')}</p>
              <p className="text-[11.5px] text-ink-4">{t('adminUsers.invite.accessHint', { defaults: defaultsLabel })}</p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t('adminUsers.invite.presets.label')}>
            {Object.keys(PRESETS).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={presetOn(k)}
                onClick={() => applyPreset(k)}
                className={cx('h-8 rounded-full px-3 text-[12px] font-semibold transition', presetOn(k) ? 'bg-ink text-white' : 'bg-white text-ink-2 shadow-chip hover:bg-soft')}
              >
                {t(`adminUsers.invite.presets.${k}`)}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {manageable.map((m) => (
              <label key={m.id} className="flex items-center gap-2.5 rounded-xl bg-white/70 p-2 ring-1 ring-black/[.04]">
                <ModuleTile module={m.id} size={26} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11.5px] font-semibold text-ink-3">{t(`admin.modules.${m.id}`)}</span>
                  <select
                    aria-label={t('adminUsers.drawer.access.roleFor', { module: t(`admin.modules.${m.id}`) })}
                    value={f.access[m.id] || ''}
                    onChange={(e) => set({ access: { ...f.access, [m.id]: e.target.value || undefined } })}
                    className="mt-0.5 h-7 w-full rounded-lg bg-transparent text-[16px] font-semibold text-ink outline-none focus-visible:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:text-[12.5px]"
                  >
                    <option value="">{t('admin.noRole')}</option>
                    {rolesOf(m.id).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            ))}
          </div>
          {crmNeed > 0 && crmLeft < crmNeed && <Note className="mt-3">{t('adminUsers.invite.seatWarn', { left: Math.max(0, crmLeft), need: crmNeed })}</Note>}
        </div>
      </div>
    </Modal>
  );
}
