import { givenName } from '../../../../platform/people';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, KeyRound, Mail, PauseCircle, PlayCircle, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../../platform/i18n';
import usersEn from '../../../../platform/i18n/locales/en/adminUsers';
import { demoNow } from '../../../../platform/clock';
import { useAccess, useStore, useUi } from '../../../../platform/store';
import { Avatar, EASE, Field, Pill, Segmented, cx, inputCls } from '../../../../ui/ui';
import { MfaBadge, ModuleTile, ScopeBadge, StatusBadge, useAdminCan, useDirectory } from '../common';
import { DeptCrumb, DeptOptions } from '../org/deptUtils';
import { ConfirmBox, Note, invitedAt, useGuards, useInviteExpiry, usePreviewAs } from './shared';

const KNOWN_ACTIONS = new Set(Object.keys(usersEn.activity.actions));
const quickBtn = 'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-[12px] font-semibold text-ink shadow-chip transition hover:bg-soft disabled:pointer-events-none disabled:opacity-45';

/** Text input that saves on blur / Enter and reverts on Escape */
function SavedInput({ value, onSave, label, required, requiredMsg, placeholder }) {
  const [draft, setDraft] = useState(value || '');
  const [err, setErr] = useState('');
  useEffect(() => {
    setDraft(value || '');
    setErr('');
  }, [value]);
  const commit = () => {
    const v = draft.trim();
    if (v === (value || '')) return setErr('');
    if (required && !v) {
      setErr(requiredMsg);
      return;
    }
    setErr('');
    onSave(v);
  };
  return (
    <>
      <input
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.stopPropagation();
            setDraft(value || '');
            setErr('');
          }
        }}
        aria-invalid={!!err}
        className={cx(inputCls, err && 'shadow-[0_0_0_2px_rgba(210,69,69,.45)]')}
      />
      {err && <span className="mt-1 block text-[11.5px] text-[#c43d3d]">{err}</span>}
    </>
  );
}

function ReadRow({ label, children }) {
  return (
    <div className="flex justify-between gap-4 border-b border-black/[.05] py-2.5 text-[12.5px] last:border-b-0">
      <span className="shrink-0 text-ink-4">{label}</span>
      <span className="min-w-0 truncate text-right font-semibold text-ink-2">{children}</span>
    </div>
  );
}

function ProfileTab({ user, canEdit }) {
  const { t, fmt } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const { users, departments, userById, audit } = useDirectory();
  const save = (field, patch) => {
    dispatch({ type: 'erp/user.update', id: user.id, patch });
    toast(t('adminUsers.toast.saved', { field }));
  };
  // a manager can't be the person themself or anyone who (indirectly) reports to them
  const managerChoices = useMemo(() => {
    const below = new Set([user.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const u of users) if (u.manager && below.has(u.manager) && !below.has(u.id)) (below.add(u.id), (grew = true));
    }
    return users.filter((u) => !below.has(u.id) && u.status !== 'suspended').sort((a, b) => a.name.localeCompare(b.name));
  }, [users, user.id]);
  const reports = users.filter((u) => u.manager === user.id);
  const L = (k) => t(`adminUsers.drawer.profile.${k}`);
  const manager = userById[user.manager];

  return (
    <div className="space-y-3.5">
      {canEdit ? (
        <>
          <Field label={L('nick')} hint={L('nickHint')}>
            <SavedInput label={L('nick')} value={user.nick || ''} placeholder={givenName(user.name)} onSave={(v) => save(L('nick'), { nick: v.trim() || undefined })} />
          </Field>
          <Field label={L('title')}>
            <SavedInput label={L('title')} value={user.title} required requiredMsg={L('required')} onSave={(v) => save(L('title'), { title: v })} />
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label={L('dept')}>
              <select value={user.dept || ''} onChange={(e) => save(L('dept'), { dept: e.target.value })} className={inputCls}>
                <DeptOptions departments={departments} selected={user.dept} />
              </select>
            </Field>
            <Field label={L('manager')}>
              <select value={user.manager || ''} onChange={(e) => save(L('manager'), { manager: e.target.value || null })} className={inputCls}>
                <option value="">{L('noManager')}</option>
                {manager && !managerChoices.includes(manager) && <option value={manager.id}>{manager.name}</option>}
                {managerChoices.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label={L('location')}>
            <SavedInput label={L('location')} value={user.location} onSave={(v) => save(L('location'), { location: v })} />
          </Field>
        </>
      ) : (
        <div className="rounded-2xl bg-white/70 px-3.5 py-1 ring-1 ring-black/[.04]">
          <ReadRow label={L('nick')}>{givenName(user)}</ReadRow>
          <ReadRow label={L('title')}>{user.title || '—'}</ReadRow>
          <ReadRow label={L('dept')}>
            <DeptCrumb id={user.dept} departments={departments} />
          </ReadRow>
          <ReadRow label={L('manager')}>{manager?.name || L('noManager')}</ReadRow>
          <ReadRow label={L('location')}>{user.location || '—'}</ReadRow>
        </div>
      )}
      <div className="rounded-2xl bg-white/70 px-3.5 py-1 ring-1 ring-black/[.04]">
        <ReadRow label={L('email')}>{user.email}</ReadRow>
        <ReadRow label={L('joined')}>{user.joined ? fmt.date(`${user.joined}T12:00:00`) : '—'}</ReadRow>
        {user.status === 'invited' ? (
          <ReadRow label={L('invited')}>{fmt.relative((invitedAt(user, audit) || demoNow()) - demoNow())}</ReadRow>
        ) : (
          <ReadRow label={L('lastActive')}>{user.lastActive ? fmt.relative(user.lastActive - demoNow()) : t('adminUsers.never')}</ReadRow>
        )}
      </div>
      <div>
        <p className="mb-1.5 text-[12px] font-semibold text-ink-2">{L('reports')}</p>
        {reports.length ? (
          <div className="flex flex-wrap gap-1.5">
            {reports.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-2.5 text-[11.5px] font-semibold text-ink-2 shadow-chip">
                <Avatar name={r.name} size={20} me={r.id === 'ava'} />
                {r.name}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-ink-4">{L('noReports')}</p>
        )}
      </div>
    </div>
  );
}

function AccessTab({ user, canEdit, onPreview, canPreview }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const can = useAdminCan();
  const guards = useGuards();
  const { modules, rolesOf, roleById } = useDirectory();
  const L = (k, v) => t(`adminUsers.drawer.access.${k}`, v);
  const change = (m, role) => {
    dispatch({ type: 'erp/user.access', id: user.id, module: m.id, role: role || null });
    toast(t('adminUsers.toast.access', { name: user.name, module: t(`admin.modules.${m.id}`), role: role ? roleById[role]?.name : t('admin.noRole') }));
  };
  return (
    <div className="space-y-2">
      <p className="text-[12px] text-ink-3">{L('intro')}</p>
      {user.status === 'suspended' && <Note>{L('suspendedNote', { name: user.name })}</Note>}
      {modules.map((m) => {
        const roleId = user.access?.[m.id] || '';
        const role = roleById[roleId];
        // why this row is locked (shown under the select), if it is
        let lock = null;
        if (m.id === 'admin' && canEdit) {
          if (!can('roles', 'edit')) lock = t('adminUsers.guard.adminRoles');
          else lock = guards.isSelf(user) ? t('adminUsers.guard.selfShort') : null;
        }
        const editable = canEdit && m.enabled && !lock;
        return (
          <div key={m.id} className={cx('flex items-start gap-3 rounded-2xl p-3 ring-1', m.enabled ? 'bg-white/80 ring-black/[.04]' : 'bg-[#f1f2f2] ring-black/[.03]')}>
            <ModuleTile module={m.id} size={32} className={!m.enabled ? 'opacity-45 grayscale' : ''} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <p className={cx('text-[13px] font-semibold', m.enabled ? 'text-ink' : 'text-ink-3')}>{t(`admin.modules.${m.id}`)}</p>
                {!m.enabled && <Pill tone="grey">{L('disabled')}</Pill>}
              </div>
              {editable ? (
                <select
                  aria-label={L('roleFor', { module: t(`admin.modules.${m.id}`) })}
                  value={roleId}
                  onChange={(e) => {
                    const next = e.target.value || null;
                    const why = m.id === 'admin' ? guards.adminRole(user, next) : null;
                    if (why) return toast(why, { tone: 'error' });
                    change(m, next);
                  }}
                  className="mt-1.5 h-9 w-full rounded-xl bg-white px-2.5 text-[16px] font-semibold text-ink-2 shadow-chip outline-none focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:text-[12.5px]"
                >
                  <option value="">{t('admin.noRole')}</option>
                  {rolesOf(m.id).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className={cx('mt-0.5 text-[12.5px] font-semibold', role ? 'text-ink-2' : 'text-ink-4')}>{role ? role.name : t('admin.noRole')}</p>
              )}
              {role && (
                <div className="mt-1.5 flex items-start gap-2">
                  <ScopeBadge scope={role.scope} />
                  <span className="min-w-0 text-[11.5px] leading-snug text-ink-4">{role.description}</span>
                </div>
              )}
              {m.id === 'admin' && role?.id === 'org-admin' && canEdit && guards.lastAdmin(user) && !guards.isSelf(user) && <p className="mt-1.5 text-[11.5px] leading-snug text-[#8a5a0c]">{t('adminUsers.guard.lastAdmin', { name: user.name })}</p>}
              {lock && <p className="mt-1.5 text-[11.5px] leading-snug text-[#8a5a0c]">{lock}</p>}
              {!m.enabled && canEdit && <p className="mt-1.5 text-[11.5px] leading-snug text-ink-4">{L('disabledHint')}</p>}
              {m.id === 'crm' && role && canPreview && (
                <p className="mt-1.5 text-[11.5px] text-ink-4">
                  {L('crmHint', { name: user.name })}{' '}
                  <button type="button" onClick={onPreview} className="font-bold text-brand-700 hover:underline">
                    {L('previewLink')}
                  </button>
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ActivityTab({ user }) {
  const { t, fmt } = useI18n();
  const { audit, userById } = useDirectory();
  const access = useAccess();
  const entries = useMemo(
    () => audit.filter((a) => a.target === user.id || a.actor === user.id || (a.target && (a.target === user.email || (a.action === 'user.deleted' && a.target === user.name)))).sort((a, b) => b.at - a.at),
    [audit, user.id, user.email, user.name],
  );
  const now = demoNow();
  const label = (code) => (KNOWN_ACTIONS.has(code) ? t(`adminUsers.activity.actions.${code}`) : code);
  if (!entries.length) return <p className="py-6 text-center text-[12.5px] text-ink-4">{t('adminUsers.drawer.activity.empty', { name: user.name })}</p>;
  return (
    <ol className="relative space-y-0.5 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-black/[.07]">
      {entries.map((e) => {
        const actor = e.actor === 'system' ? t('adminUsers.drawer.activity.system') : e.actor === access.real.id ? t('adminUsers.drawer.activity.you') : userById[e.actor]?.name || e.actor;
        const byOther = e.actor !== user.id;
        return (
          <li key={e.id} className="relative flex gap-3 rounded-xl py-2 pl-0 pr-1">
            <span className={cx('relative z-[1] mt-1 grid h-[23px] w-[23px] shrink-0 place-items-center rounded-full ring-4 ring-panel', byOther ? 'bg-[#eaf0fd]' : 'bg-brand-50')}>
              <span className={cx('h-2 w-2 rounded-full', byOther ? 'bg-[#5b7be0]' : 'bg-brand-500')} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-[12.5px] font-semibold text-ink">{label(e.action)}</p>
                <time className="shrink-0 text-[11px] font-medium text-ink-4" dateTime={new Date(e.at).toISOString()} title={`${fmt.date(e.at)} ${fmt.time(e.at)}`}>
                  {fmt.relative(e.at - now)}
                </time>
              </div>
              <p className="mt-0.5 text-[11.5px] leading-snug text-ink-3">
                {[byOther ? t('adminUsers.drawer.activity.by', { name: actor }) : null, e.target && ![user.id, user.email, user.name].includes(e.target) ? userById[e.target]?.name || e.target : null, e.meta].filter(Boolean).join(' · ')}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function UserDrawer({ user, onClose, onNavigate, initialConfirm }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const can = useAdminCan();
  const guards = useGuards();
  const expiry = useInviteExpiry();
  const preview = usePreviewAs(onNavigate);
  const { departments } = useDirectory();
  const [tab, setTab] = useState('profile');
  const [confirm, setConfirm] = useState(null); // 'suspend' | 'delete' | 'reset2fa'
  const lastId = useRef(null);
  // a different person resets the tab; the confirm the caller asked for (e.g. "Suspend…" from the row menu) shows right away
  useEffect(() => {
    if (!user) return;
    if (lastId.current !== user.id) setTab('profile');
    lastId.current = user.id;
    setConfirm(initialConfirm || null);
  }, [user?.id, initialConfirm]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user) return;
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]') && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [user, onClose]);

  const canEdit = can('users', 'edit');
  const anyWrite = canEdit || can('users', 'suspend') || can('users', 'delete') || can('users', 'invite') || can('users', 'impersonate');

  const suspend = useCallback(() => {
    dispatch({ type: 'erp/user.update', id: user.id, patch: { status: 'suspended' } });
    toast(t('adminUsers.toast.suspended', { name: user.name }), { action: { label: t('common.actions.undo'), run: () => dispatch({ type: 'erp/user.update', id: user.id, patch: { status: 'active' } }) } });
    setConfirm(null);
  }, [dispatch, toast, t, user]);

  return createPortal(
    <AnimatePresence>
      {user && (
        <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0b1410]/30" onClick={onClose} />
          <motion.aside
            role="complementary"
            aria-label={t('adminUsers.drawer.title')}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="absolute bottom-2 right-2 top-2 flex w-[min(440px,calc(100vw-16px))] flex-col overflow-y-auto overscroll-contain rounded-[22px] bg-panel shadow-pop"
          >
            <div className="flex items-start gap-3.5 p-5 pb-4">
              <Avatar name={user.name} size={52} me={user.id === 'ava'} />
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold leading-tight tracking-[-0.02em] text-ink">{user.name}</p>
                <p className="mt-0.5 truncate text-[12.5px] text-ink-3">{user.title || '—'}</p>
                <DeptCrumb id={user.dept} departments={departments} className="mt-0.5 text-[12px]" />
                <a href={`mailto:${user.email}`} className="mt-0.5 block truncate text-[12px] font-medium text-ink-4 hover:text-brand-700">
                  {user.email}
                </a>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge status={user.status} />
                  <MfaBadge on={!!user.mfa} />
                  {user.guest && <Pill tone="violet">{t('adminUsers.guest')}</Pill>}
                  {guards.isSelf(user) && <Pill tone="green">{t('adminUsers.you')}</Pill>}
                </div>
              </div>
              <button onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label={t('adminUsers.drawer.close')}>
                <X size={16} />
              </button>
            </div>

            {user.status === 'invited' && (
              <div className="mx-5 mb-3 flex items-center justify-between gap-3 rounded-xl bg-[#eaf0fd] px-3 py-2 text-[12px] text-[#3c56b3]">
                <span className="min-w-0 font-semibold">{t('adminUsers.invitedLine', { expiry: expiry(user, demoNow()) })}</span>
                {can('users', 'invite') && (
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({ type: 'erp/user.update', id: user.id, patch: { invitedAt: demoNow() } });
                      toast(t('adminUsers.toast.resent', { email: user.email }));
                    }}
                    className="h-7 shrink-0 rounded-full bg-white px-2.5 text-[11.5px] font-bold text-[#3c56b3] shadow-chip hover:bg-[#f6f8fe]"
                  >
                    {t('adminUsers.resend')}
                  </button>
                )}
              </div>
            )}

            {anyWrite && (
              <div className="flex flex-wrap gap-2 px-5">
                {can('users', 'impersonate') && !guards.isSelf(user) && (
                  <button type="button" className={quickBtn} disabled={user.status === 'suspended'} title={user.status === 'suspended' ? t('adminUsers.guard.previewSuspended') : undefined} onClick={() => preview(user)}>
                    <Eye size={14} className="text-brand-700" /> {t('adminUsers.drawer.actions.preview')}
                  </button>
                )}
                {can('users', 'suspend') && user.status === 'active' && (
                  <button type="button" className={quickBtn} onClick={() => setConfirm(confirm === 'suspend' ? null : 'suspend')} aria-expanded={confirm === 'suspend'} disabled={!!guards.suspend(user)}>
                    <PauseCircle size={14} className="text-[#b9741a]" /> {t('adminUsers.drawer.actions.suspend')}
                  </button>
                )}
                {can('users', 'suspend') && user.status === 'suspended' && (
                  <button
                    type="button"
                    className={quickBtn}
                    onClick={() => {
                      dispatch({ type: 'erp/user.update', id: user.id, patch: { status: 'active' } });
                      toast(t('adminUsers.toast.reactivated', { name: user.name }));
                    }}
                  >
                    <PlayCircle size={14} className="text-brand-700" /> {t('adminUsers.drawer.actions.reactivate')}
                  </button>
                )}
                {can('users', 'invite') && user.status === 'invited' && (
                  <button
                    type="button"
                    className={quickBtn}
                    onClick={() => {
                      dispatch({ type: 'erp/user.update', id: user.id, patch: { invitedAt: demoNow() } });
                      toast(t('adminUsers.toast.resent', { email: user.email }));
                    }}
                  >
                    <Mail size={14} className="text-[#4361c9]" /> {t('adminUsers.drawer.actions.resend')}
                  </button>
                )}
                {canEdit && user.mfa && user.status !== 'invited' && (
                  <button type="button" className={quickBtn} onClick={() => setConfirm(confirm === 'reset2fa' ? null : 'reset2fa')} aria-expanded={confirm === 'reset2fa'}>
                    <KeyRound size={14} className="text-ink-3" /> {t('adminUsers.drawer.actions.reset2fa')}
                  </button>
                )}
                {can('users', 'delete') && (user.status === 'invited' || user.status === 'suspended') && (
                  <button type="button" className={cx(quickBtn, 'text-[#c43d3d]')} onClick={() => setConfirm(confirm === 'delete' ? null : 'delete')} aria-expanded={confirm === 'delete'} disabled={!!guards.remove(user)}>
                    <Trash2 size={14} /> {user.status === 'invited' ? t('adminUsers.drawer.actions.revoke') : t('adminUsers.drawer.actions.delete')}
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2 px-5 pt-3 empty:hidden">
              {(can('users', 'suspend') || can('users', 'delete')) && guards.suspend(user) && user.status !== 'invited' && <Note>{guards.suspend(user)}</Note>}
              {confirm === 'suspend' && !guards.suspend(user) && (
                <ConfirmBox tone="warn" text={t('adminUsers.drawer.confirm.suspend', { name: user.name })} confirmLabel={t('adminUsers.drawer.actions.suspend')} cancelLabel={t('adminUsers.drawer.confirm.cancel')} onCancel={() => setConfirm(null)} onConfirm={suspend} />
              )}
              {confirm === 'reset2fa' && (
                <ConfirmBox
                  tone="warn"
                  text={t('adminUsers.drawer.confirm.reset2fa', { name: user.name })}
                  confirmLabel={t('adminUsers.drawer.actions.reset2fa')}
                  cancelLabel={t('adminUsers.drawer.confirm.cancel')}
                  onCancel={() => setConfirm(null)}
                  onConfirm={() => {
                    dispatch({ type: 'erp/user.update', id: user.id, patch: { mfa: false } });
                    toast(t('adminUsers.toast.reset2fa', { name: user.name }));
                    setConfirm(null);
                  }}
                />
              )}
              {confirm === 'delete' && !guards.remove(user) && (user.status === 'invited' || user.status === 'suspended') && (
                <ConfirmBox
                  text={user.status === 'invited' ? t('adminUsers.drawer.confirm.revoke', { email: user.email }) : t('adminUsers.drawer.confirm.delete', { name: user.name })}
                  confirmLabel={user.status === 'invited' ? t('adminUsers.drawer.actions.revoke') : t('adminUsers.drawer.actions.delete')}
                  cancelLabel={t('adminUsers.drawer.confirm.cancel')}
                  onCancel={() => setConfirm(null)}
                  onConfirm={() => {
                    dispatch({ type: 'erp/user.remove', id: user.id });
                    toast(t('adminUsers.toast.deleted', { name: user.name }));
                    onClose();
                  }}
                />
              )}
              {!canEdit && <Note tone="grey">{t('admin.readOnly')}</Note>}
            </div>

            <div className="px-5 pt-4">
              <Segmented
                size="sm"
                value={tab}
                onChange={setTab}
                className="w-full bg-[#eef0ef] [&>button]:flex-1"
                options={['profile', 'access', 'activity'].map((k) => ({ value: k, label: t(`adminUsers.drawer.tabs.${k}`) }))}
              />
            </div>
            <div className="px-5 pb-6 pt-4">
              {tab === 'profile' && <ProfileTab user={user} canEdit={canEdit} />}
              {tab === 'access' && <AccessTab user={user} canEdit={canEdit} canPreview={can('users', 'impersonate') && !guards.isSelf(user) && user.status !== 'suspended'} onPreview={() => preview(user)} />}
              {tab === 'activity' && <ActivityTab user={user} />}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
