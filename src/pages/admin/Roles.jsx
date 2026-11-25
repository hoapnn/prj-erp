import { Columns3, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminCan, useDirectory } from '../../components/admin/common';
import CompareTable from '../../components/admin/roles/CompareTable';
import RoleEditor from '../../components/admin/roles/RoleEditor';
import RoleList from '../../components/admin/roles/RoleList';
import { DeleteRoleModal, NewRoleModal } from '../../components/admin/roles/RoleModals';
import { clonePerms } from '../../components/admin/roles/perm';
import { Btn, PageHeader, Reveal, Segmented, cx } from '../../components/ui';
import { useI18n } from '../../i18n';
import { useStore, useUi } from '../../store';

const newId = () => `r-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export default function AdminRoles({ onNavigate, params }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const dir = useDirectory();
  const can = useAdminCan();
  const canEdit = can('roles', 'edit');
  const canOpenUsers = can('users', 'view');

  const linked = params?.role ? dir.roleById[params.role] : null;
  const [module, setModule] = useState(linked?.module || (dir.modules.some((m) => m.id === params?.module) ? params.module : 'crm'));
  const [selected, setSelected] = useState(linked?.id || null);
  const [compare, setCompare] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);

  // deep link: onNavigate('admin-roles', { role }) picks the role (and its module)
  useEffect(() => {
    const r = params?.role && dir.roleById[params.role];
    if (!r) return;
    setModule(r.module);
    setSelected(r.id);
    setCompare(false);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const roles = dir.rolesOf(module);
  const role = roles.find((r) => r.id === selected) || roles[0];
  const membersOf = useCallback((id) => dir.users.filter((u) => u.access?.[module] === id), [dir.users, module]);

  const changeModule = (m) => {
    setModule(m);
    setSelected(null);
  };
  const pick = (id) => {
    setSelected(id);
    setCompare(false);
  };

  const uniqueName = (base, mod) => {
    const taken = new Set(dir.rolesOf(mod).map((r) => r.name.toLowerCase()));
    let name = t('adminRoles.copyName', { name: base });
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = t('adminRoles.copyNameN', { name: base, n });
    return name;
  };
  const create = ({ module: mod, name, description, from }, toastKey = 'adminRoles.create.created') => {
    if (!canEdit) return;
    const src = from ? dir.roleById[from] : null;
    const id = newId();
    dispatch({
      type: 'erp/role.add',
      role: { id, module: mod, name, description: description || '', scope: src?.scope || (mod === 'admin' ? 'all' : 'own'), permissions: clonePerms(src?.permissions), ...(src ? { basedOn: src.id } : {}) },
    });
    setModule(mod);
    setSelected(id);
    setCompare(false);
    setCreating(false);
    toast(t(toastKey, { name }));
  };
  const duplicate = (r) => create({ module: r.module, name: uniqueName(r.name, r.module), description: r.description, from: r.id }, 'adminRoles.create.duplicated');
  const remove = (r, fallback) => {
    if (!canEdit || !r || r.builtIn) return;
    const to = fallback ? dir.roleById[fallback] : null;
    dispatch({ type: 'erp/role.remove', id: r.id, fallback: fallback || null });
    setDeleting(null);
    setSelected(to?.id || null);
    toast(to && membersOf(r.id).length ? t('adminRoles.remove.doneMoved', { name: r.name, role: to.name }) : t('adminRoles.remove.done', { name: r.name }));
  };

  const moduleOptions = dir.modules.map((m) => ({ value: m.id, label: t(`admin.modules.${m.id}`) }));

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={t('adminRoles.title')}
        subtitle={t('adminRoles.subtitle')}
        actions={
          <>
            <Btn variant={compare ? 'dark' : 'soft'} icon={Columns3} aria-pressed={compare} onClick={() => setCompare((c) => !c)} className="!h-[42px]">
              {t(compare ? 'adminRoles.compareOn' : 'adminRoles.compare')}
            </Btn>
            {canEdit && (
              <Btn icon={Plus} onClick={() => setCreating(true)}>
                {t('adminRoles.newRole')}
              </Btn>
            )}
          </>
        }
      />

      <Reveal i={1} className="flex flex-wrap items-center gap-3">
        <label className="w-full sm:hidden">
          <span className="sr-only">{t('adminRoles.moduleLabel')}</span>
          <select value={module} onChange={(e) => changeModule(e.target.value)} className="h-11 w-full rounded-full bg-white px-4 text-[16px] font-semibold text-ink shadow-chip outline-none">
            {moduleOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <div className="scroll-x -mx-1 -my-1.5 hidden max-w-[calc(100%+8px)] overflow-x-auto px-1 py-1.5 sm:block" role="group" aria-label={t('adminRoles.moduleLabel')}>
          <Segmented size="sm" value={module} onChange={changeModule} className="bg-[#f1f3f2]" options={moduleOptions} />
        </div>
        <span className="text-[12px] font-medium text-ink-4">{t('adminRoles.roles', { count: roles.length })}</span>
      </Reveal>

      {compare ? (
        <Reveal i={2}>
          <CompareTable module={module} roles={roles} membersOf={membersOf} onPick={pick} />
        </Reveal>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(240px,280px)_minmax(0,1fr)] xl:items-start">
          <Reveal i={2} className="min-w-0 xl:sticky xl:top-4">
            <RoleList module={module} roles={roles} selected={role?.id} onSelect={pick} membersOf={membersOf} />
          </Reveal>
          <Reveal i={3} className={cx('min-w-0')}>
            {role && (
              <RoleEditor
                key={role.id}
                role={role}
                module={module}
                members={membersOf(role.id)}
                canEdit={canEdit}
                canOpenUsers={canOpenUsers}
                onNavigate={onNavigate}
                onDuplicate={duplicate}
                onDelete={(r) => setDeleting(r)}
              />
            )}
          </Reveal>
        </div>
      )}

      {canEdit && (
        <>
          <NewRoleModal open={creating} onClose={() => setCreating(false)} defaultModule={module} defaultFrom={role?.module === module ? role.id : null} onCreate={create} />
          <DeleteRoleModal role={deleting} onClose={() => setDeleting(null)} members={deleting ? membersOf(deleting.id) : []} onConfirm={remove} />
        </>
      )}
    </div>
  );
}
