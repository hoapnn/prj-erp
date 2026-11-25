import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { Btn, Field, Modal, cx, inputCls } from '../../../../ui/ui';
import { useDirectory } from '../common';
import { countGranted } from './perm';

const selectCls = cx(inputCls, 'pr-8 font-semibold');

/** New role: module, name, optional description, and a role to copy permissions and scope from */
export function NewRoleModal({ open, onClose, defaultModule, defaultFrom, onCreate }) {
  const { t } = useI18n();
  const { modules, rolesOf } = useDirectory();
  const [module, setModule] = useState(defaultModule);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [from, setFrom] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setModule(defaultModule);
    setName('');
    setDesc('');
    setFrom(defaultFrom || rolesOf(defaultModule)[0]?.id || '');
    setTried(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const roles = rolesOf(module);
  const trimmed = name.trim();
  const taken = trimmed && roles.some((r) => r.name.toLowerCase() === trimmed.toLowerCase());
  const error = !trimmed ? (tried ? t('adminRoles.nameRequired') : '') : taken ? t('adminRoles.create.taken', { module: t(`admin.modules.${module}`) }) : '';
  const submit = (e) => {
    e?.preventDefault();
    setTried(true);
    if (!trimmed || taken) return;
    onCreate({ module, name: trimmed, description: desc.trim(), from: from || null });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('adminRoles.create.title')}
      subtitle={t('adminRoles.create.subtitle')}
      width={480}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('adminRoles.create.cancel')}
          </Btn>
          <Btn onClick={submit}>{t('adminRoles.create.submit')}</Btn>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3.5">
        <Field label={t('adminRoles.create.module')}>
          <select
            value={module}
            onChange={(e) => {
              setModule(e.target.value);
              setFrom(rolesOf(e.target.value)[0]?.id || '');
            }}
            className={selectCls}
          >
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {t(`admin.modules.${m.id}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('adminRoles.create.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit(e)} placeholder={t('adminRoles.create.namePlaceholder')} maxLength={60} aria-invalid={!!error || undefined} className={cx(inputCls, error && '!shadow-[0_0_0_2px_rgba(210,69,69,.55)]')} />
          {error && <span className="mt-1 block text-[11.5px] font-medium text-[#c43d3d]">{error}</span>}
        </Field>
        <Field label={t('adminRoles.create.from')}>
          <select value={from} onChange={(e) => setFrom(e.target.value)} className={selectCls}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
            <option value="">{t('adminRoles.create.blank')}</option>
          </select>
        </Field>
        <Field label={t('adminRoles.create.description')}>
          <input value={desc} onChange={(e) => setDesc(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit(e)} maxLength={240} className={inputCls} />
        </Field>
      </form>
    </Modal>
  );
}

/** Delete a custom role; its members move to another role of the module (or lose access to it) */
export function DeleteRoleModal({ role, onClose, members, onConfirm }) {
  const { t } = useI18n();
  const { rolesOf } = useDirectory();
  // keep the last role so the dialog doesn't blank out while it animates away
  const last = useRef({ role: null, members: [] });
  if (role) last.current = { role, members };
  const r = role || last.current.role;
  const shownMembers = role ? members : last.current.members;
  const others = r ? rolesOf(r.module).filter((x) => x.id !== r.id) : [];
  const [fallback, setFallback] = useState('');
  useEffect(() => {
    if (!role) return;
    // default: the role it was copied from, else the least-privileged role that still grants something
    const based = others.find((x) => x.id === role.basedOn);
    const least = [...others].filter((x) => countGranted(x.module, x.permissions) > 0).sort((a, b) => countGranted(a.module, a.permissions) - countGranted(b.module, b.permissions))[0];
    setFallback((based || least || others[0])?.id || '');
  }, [role?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const moduleName = r ? t(`admin.modules.${r.module}`) : '';
  const n = shownMembers.length;

  return (
    <Modal
      open={!!role}
      onClose={onClose}
      title={r ? t('adminRoles.remove.title', { name: r.name }) : ''}
      subtitle={t('adminRoles.remove.subtitle')}
      width={460}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('adminRoles.remove.cancel')}
          </Btn>
          <Btn onClick={() => onConfirm(r, fallback || null)} className="!from-[#d24545] !to-[#b43030] !shadow-[0_10px_22px_-8px_rgba(180,48,48,.6)]">
            {t('adminRoles.remove.confirm')}
          </Btn>
        </>
      }
    >
      {n ? (
        <div className="space-y-3">
          <p className="text-[13px] leading-relaxed text-ink-3">{t('adminRoles.remove.members', { count: n, module: moduleName })}</p>
          <Field label={t('adminRoles.remove.fallback')}>
            <select value={fallback} onChange={(e) => setFallback(e.target.value)} className={selectCls}>
              {others.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
              <option value="">{t('adminRoles.remove.noAccess', { module: moduleName })}</option>
            </select>
          </Field>
        </div>
      ) : (
        <p className="text-[13px] leading-relaxed text-ink-3">{t('adminRoles.remove.noMembers')}</p>
      )}
    </Modal>
  );
}
