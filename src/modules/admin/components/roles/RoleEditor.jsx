import { ArrowRight, Check as CheckIcon, Copy, Lock, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SCOPES } from '../../../../platform/data/erp';
import { useI18n } from '../../../../platform/i18n';
import { useStore } from '../../../../platform/store';
import { Avatar, Btn, Card, CardTitle, Pill, cx, inputCls } from '../../../../ui/ui';
import { ScopeBadge } from '../common';
import PermissionMatrix from './PermissionMatrix';
import { countGranted } from './perm';

function useSavedFlash() {
  const [on, setOn] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [
    on,
    () => {
      setOn(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setOn(false), 1600);
    },
  ];
}

function MemberChips({ members, canOpenUsers, onNavigate }) {
  const { t } = useI18n();
  const MAX = 18;
  return (
    <div className="flex flex-wrap gap-1.5">
      {members.slice(0, MAX).map((u) => {
        const inner = (
          <>
            <Avatar name={u.name} size={22} me={u.id === 'ava'} />
            <span className={cx('truncate', u.status === 'suspended' && 'line-through decoration-ink-4/60')}>{u.name}</span>
            {u.status !== 'active' && <span className="text-[10.5px] font-semibold text-ink-4">· {t(`admin.status.${u.status}`)}</span>}
          </>
        );
        const cls = 'inline-flex max-w-full items-center gap-1.5 rounded-full bg-white py-[3px] pl-[3px] pr-2.5 text-[12px] font-semibold text-ink-2 shadow-chip';
        return canOpenUsers ? (
          <button key={u.id} type="button" onClick={() => onNavigate('admin-users', { user: u.id })} aria-label={t('adminRoles.people.open', { name: u.name })} className={cx(cls, 'transition hover:bg-brand-50 hover:text-brand-800')}>
            {inner}
          </button>
        ) : (
          <span key={u.id} className={cls}>
            {inner}
          </span>
        );
      })}
      {members.length > MAX && <span className="self-center px-1 text-[12px] font-semibold text-ink-4">+{members.length - MAX}</span>}
    </div>
  );
}

export default function RoleEditor({ role, module, members, canEdit, canOpenUsers, onNavigate, onDuplicate, onDelete }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const editable = canEdit && !role.builtIn;
  const [name, setName] = useState(role.name);
  const [desc, setDesc] = useState(role.description || '');
  const [saved, flash] = useSavedFlash();
  useEffect(() => setName(role.name), [role.name]);
  useEffect(() => setDesc(role.description || ''), [role.description]);

  const update = (patch) => {
    if (!editable) return;
    dispatch({ type: 'erp/role.update', id: role.id, patch });
    flash();
  };
  const commitName = () => {
    const v = name.trim();
    if (!v) return setName(role.name);
    if (v !== role.name) update({ name: v });
    if (v !== name) setName(v);
  };
  const commitDesc = () => {
    const v = desc.trim();
    if (v !== (role.description || '')) update({ description: v });
  };
  const moduleName = t(`admin.modules.${module}`);
  const granted = countGranted(module, role.permissions);

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1 basis-[280px]">
            {editable ? (
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') {
                    setName(role.name);
                    requestAnimationFrame(() => e.target.blur());
                  }
                }}
                aria-label={t('adminRoles.name')}
                maxLength={60}
                className="-ml-2 h-10 w-full max-w-[420px] rounded-xl bg-transparent px-2 text-[20px] font-bold tracking-[-0.02em] text-ink outline-none transition hover:bg-white focus:bg-white focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)]"
              />
            ) : (
              <h2 className="text-[20px] font-bold leading-10 tracking-[-0.02em] text-ink">{role.name}</h2>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Pill tone={role.builtIn ? 'grey' : 'violet'}>{t(role.builtIn ? 'admin.builtIn' : 'admin.custom')}</Pill>
              {module !== 'admin' && <ScopeBadge scope={role.scope} />}
              <span className="flex items-center gap-1 px-1 text-[11.5px] font-medium text-ink-4">
                <Users size={12} /> {t('adminRoles.members', { count: members.length })}
              </span>
            </div>
            {editable ? (
              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                onBlur={commitDesc}
                rows={2}
                maxLength={240}
                placeholder={t('adminRoles.descriptionPlaceholder')}
                aria-label={t('adminRoles.description')}
                className="-ml-2 mt-2 block w-full max-w-[640px] resize-none rounded-xl bg-transparent px-2 py-1.5 text-[16px] leading-snug text-ink-3 outline-none transition placeholder:text-ink-4 hover:bg-white focus:bg-white focus:text-ink-2 focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:text-[13px]"
              />
            ) : (
              role.description && <p className="mt-2 max-w-[640px] text-[13px] leading-snug text-ink-3">{role.description}</p>
            )}
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Btn variant="soft" icon={Copy} onClick={() => onDuplicate(role)}>
                {t('adminRoles.duplicate')}
              </Btn>
              {!role.builtIn && (
                <Btn variant="soft" icon={Trash2} onClick={() => onDelete(role)} className="text-[#c43d3d]">
                  {t('adminRoles.delete')}
                </Btn>
              )}
            </div>
          )}
        </div>

        {role.builtIn && canEdit && (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-[#eef0ef] px-3.5 py-2.5">
            <Lock size={14} className="shrink-0 text-ink-3" />
            <p className="min-w-0 flex-1 basis-[220px] text-[12.5px] leading-snug text-ink-2">{t('adminRoles.builtInNote')}</p>
            <button type="button" onClick={() => onDuplicate(role)} className="h-8 shrink-0 rounded-full bg-white px-3.5 text-[12px] font-semibold text-brand-700 shadow-chip hover:bg-brand-50">
              {t('adminRoles.duplicateToCustomise')}
            </button>
          </div>
        )}
        {!canEdit && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#eef0ef] px-3.5 py-2.5 text-[12.5px] font-medium text-ink-2">
            <Lock size={14} className="shrink-0 text-ink-3" /> {t('admin.readOnly')}
          </p>
        )}

        <div className="mt-4 border-t border-black/[.05] pt-4">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <p className="text-[13px] font-bold text-ink">
              {t('adminRoles.people.title')} <span className="font-semibold text-ink-4">{members.length}</span>
            </p>
            {canOpenUsers && (
              <button type="button" onClick={() => onNavigate('admin-users', { module, role: role.id })} className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:underline">
                {t('adminRoles.people.manage')} <ArrowRight size={12} strokeWidth={2.4} />
              </button>
            )}
          </div>
          {members.length ? <MemberChips members={members} canOpenUsers={canOpenUsers} onNavigate={onNavigate} /> : <p className="text-[12.5px] text-ink-4">{t('adminRoles.people.none')}</p>}
        </div>
      </Card>

      <Card className="p-5">
        <CardTitle title={t('adminRoles.scope.title')} subtitle={module === 'admin' ? t('adminRoles.scope.notApplicable') : t('adminRoles.scope.text', { module: moduleName })} />
        {module !== 'admin' && (
          <div role="radiogroup" aria-label={t('adminRoles.scope.title')} className="mt-3 grid gap-2 sm:grid-cols-2 2xl:grid-cols-4">
            {SCOPES.map((s) => {
              const on = role.scope === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!editable}
                  onClick={() => !on && update({ scope: s })}
                  className={cx(
                    'flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-brand-300',
                    on ? 'bg-white shadow-card ring-1 ring-brand-300' : 'bg-white/50 ring-1 ring-black/[.05]',
                    editable && !on && 'hover:bg-white',
                    !editable && !on && 'opacity-55',
                  )}
                >
                  <span className={cx('mt-[2px] grid h-[16px] w-[16px] shrink-0 place-items-center rounded-full', on ? 'bg-brand-600' : 'bg-white ring-1 ring-inset ring-black/20')}>{on && <span className="h-1.5 w-1.5 rounded-full bg-white" />}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-ink">{t(`common.scope.${s}`)}</span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-4">{t(`common.scopeHint.${s}`)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <CardTitle
          title={t('adminRoles.matrix.title')}
          subtitle={`${t('adminRoles.matrix.text')} ${t('adminRoles.matrix.granted', { count: granted })}.`}
          right={
            saved && (
              <span role="status" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[11.5px] font-semibold text-brand-700">
                <CheckIcon size={12} strokeWidth={3} /> {t('adminRoles.saved')}
              </span>
            )
          }
        />
        <div className="mt-3">
          <PermissionMatrix module={module} permissions={role.permissions} editable={editable} onChange={(permissions) => update({ permissions })} />
        </div>
      </Card>
    </div>
  );
}
