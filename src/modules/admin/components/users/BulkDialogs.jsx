// Dialogs behind the bulk-selection bar on the Users page.
import { useEffect, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { useStore, useUi } from '../../../../platform/store';
import { Avatar, Btn, Field, Modal, inputCls } from '../../../../ui/ui';
import { ModuleTile, ScopeBadge, useAdminCan, useDirectory } from '../common';
import { DeptOptions } from '../org/deptUtils';
import { Note, orgAdminsOf, useGuards } from './shared';

function Faces({ people }) {
  return (
    <div className="flex items-center">
      {people.slice(0, 6).map((p, i) => (
        <span key={p.id} className={i ? '-ml-2' : ''} title={p.name}>
          <Avatar name={p.name} size={26} me={p.id === 'ava'} className="ring-2 ring-panel" />
        </span>
      ))}
      {people.length > 6 && <span className="ml-1.5 text-[12px] font-semibold text-ink-4">+{people.length - 6}</span>}
    </div>
  );
}

const withSkipped = (t, msg, skipped) => (skipped ? `${msg} · ${t('adminUsers.toast.skipped', { count: skipped })}` : msg);

export function BulkDeptModal({ open, people, onClose, onDone }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const { departments, deptById } = useDirectory();
  const [dept, setDept] = useState('');
  useEffect(() => {
    if (open) setDept('');
  }, [open]);
  const apply = () => {
    const moving = people.filter((p) => p.dept !== dept);
    moving.forEach((p) => dispatch({ type: 'erp/user.update', id: p.id, patch: { dept } }));
    toast(moving.length ? t('adminUsers.toast.moved', { count: moving.length, dept: deptById[dept]?.name }) : t('adminUsers.toast.nothing'));
    onDone();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('adminUsers.bulk.deptTitle', { count: people.length })}
      subtitle={t('adminUsers.bulk.deptSubtitle')}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('common.actions.cancel')}
          </Btn>
          <Btn onClick={apply} disabled={!dept}>
            {t('adminUsers.bulk.apply')}
          </Btn>
        </>
      }
    >
      <div className="space-y-4">
        <Faces people={people} />
        <Field label={t('adminUsers.bulk.deptLabel')}>
          <select value={dept} onChange={(e) => setDept(e.target.value)} className={inputCls}>
            <option value="" disabled>
              {t('adminUsers.invite.chooseDept')}
            </option>
            <DeptOptions departments={departments} selected={dept} />
          </select>
        </Field>
      </div>
    </Modal>
  );
}

export function BulkRoleModal({ open, people, onClose, onDone }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const can = useAdminCan();
  const guards = useGuards();
  const { users, modules, rolesOf, roleById } = useDirectory();
  const choices = modules.filter((m) => m.enabled && (m.id !== 'admin' || can('roles', 'edit')));
  const [module, setModule] = useState('crm');
  const [role, setRole] = useState('');
  useEffect(() => {
    if (!open) return;
    setModule('crm');
    setRole('');
  }, [open]);
  const roleObj = roleById[role];
  const apply = () => {
    const next = role || null;
    let skipped = 0;
    const admins = new Set(orgAdminsOf(users).map((u) => u.id));
    const changed = [];
    for (const p of people) {
      if ((p.access?.[module] || null) === next) continue;
      if (module === 'admin') {
        if (guards.isSelf(p)) {
          skipped++;
          continue;
        }
        if (admins.has(p.id) && next !== 'org-admin') {
          if (admins.size <= 1) {
            skipped++;
            continue;
          }
          admins.delete(p.id);
        }
      }
      changed.push(p);
    }
    changed.forEach((p) => dispatch({ type: 'erp/user.access', id: p.id, module, role: next }));
    const msg = !changed.length ? t('adminUsers.toast.nothing') : next ? t('adminUsers.toast.granted', { role: `${t(`admin.modules.${module}`)} · ${roleObj?.name}`, count: changed.length }) : t('adminUsers.toast.revoked', { module: t(`admin.modules.${module}`), count: changed.length });
    toast(withSkipped(t, msg, skipped));
    onDone();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('adminUsers.bulk.roleTitle')}
      subtitle={t('adminUsers.bulk.roleSubtitle', { count: people.length })}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('common.actions.cancel')}
          </Btn>
          <Btn onClick={apply}>{t('adminUsers.bulk.apply')}</Btn>
        </>
      }
    >
      <div className="space-y-4">
        <Faces people={people} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('adminUsers.bulk.moduleLabel')}>
            <div className="relative">
              <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2">
                <ModuleTile module={module} size={26} />
              </span>
              <select
                value={module}
                onChange={(e) => {
                  setModule(e.target.value);
                  setRole('');
                }}
                className={`${inputCls} pl-11`}
              >
                {choices.map((m) => (
                  <option key={m.id} value={m.id}>
                    {t(`admin.modules.${m.id}`)}
                  </option>
                ))}
              </select>
            </div>
          </Field>
          <Field label={t('adminUsers.bulk.roleLabel')}>
            <select value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
              <option value="">{t('admin.noRole')}</option>
              {rolesOf(module).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {roleObj && (
          <div className="flex items-start gap-2 rounded-xl bg-white/70 p-3 ring-1 ring-black/[.04]">
            <ScopeBadge scope={roleObj.scope} />
            <span className="text-[12px] leading-snug text-ink-3">{roleObj.description}</span>
          </div>
        )}
        {!can('roles', 'edit') && <Note tone="grey">{t('adminUsers.bulk.adminLocked')}</Note>}
      </div>
    </Modal>
  );
}

export function BulkSuspendModal({ open, people, onClose, onDone }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const guards = useGuards();
  const { users } = useDirectory();
  const targets = people.filter((p) => p.status === 'active');
  const apply = () => {
    const admins = new Set(orgAdminsOf(users).map((u) => u.id));
    let skipped = people.length - targets.length;
    const done = [];
    for (const p of targets) {
      if (guards.isSelf(p)) {
        skipped++;
        continue;
      }
      if (admins.has(p.id)) {
        if (admins.size <= 1) {
          skipped++;
          continue;
        }
        admins.delete(p.id);
      }
      done.push(p);
    }
    done.forEach((p) => dispatch({ type: 'erp/user.update', id: p.id, patch: { status: 'suspended' } }));
    toast(withSkipped(t, done.length ? t('adminUsers.toast.suspendedMany', { count: done.length }) : t('adminUsers.toast.nothing'), skipped));
    onDone();
  };
  const self = people.find((p) => guards.isSelf(p));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('adminUsers.bulk.suspendTitle', { count: targets.length })}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('common.actions.cancel')}
          </Btn>
          <button type="button" onClick={apply} className="inline-flex h-[42px] items-center rounded-full bg-[#c43d3d] px-[18px] text-[13px] font-semibold text-white transition hover:bg-[#ad3333] active:scale-[.98]">
            {t('adminUsers.bulk.suspendConfirm')}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Faces people={targets} />
        <p className="text-[13px] leading-snug text-ink-2">{t('adminUsers.bulk.suspendText')}</p>
        {self && <Note>{t('adminUsers.guard.self')}</Note>}
      </div>
    </Modal>
  );
}
