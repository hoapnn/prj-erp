import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { stripAccents } from '../../../../platform/clock';
import { useStore, useUi } from '../../../../platform/store';
import { Btn, Field, Modal, cx, inputCls } from '../../../../ui/ui';
import { useDirectory } from '../common';
import { DeptOptions } from './deptUtils';

/** "Customer Success" → "CS", "Partnerships" → "PAR" */
const codeFrom = (name) => {
  const words = stripAccents(name)
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 4)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
};
const errCls = 'shadow-[0_0_0_2px_rgba(210,69,69,.45)]';

export default function AddDeptModal({ open, onClose, defaultParent, onCreated }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const { departments, users, deptById } = useDirectory();
  const blank = () => ({ name: '', code: '', codeTouched: false, parent: defaultParent || departments[0]?.id || '', head: '', location: deptById[defaultParent]?.location || '', locationTouched: false, tried: false });
  const [f, setF] = useState(blank);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  useEffect(() => {
    if (open) setF(blank());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const code = (f.codeTouched ? f.code : codeFrom(f.name)).trim().toUpperCase();
  const clash = code && departments.find((d) => (d.code || '').toUpperCase() === code);
  const errors = {
    name: !f.name.trim() ? t('adminOrg.add.errors.name') : null,
    code: !code ? t('adminOrg.add.errors.code') : clash ? t('adminOrg.add.errors.codeTaken', { name: clash.name }) : null,
  };
  const valid = !errors.name && !errors.code && !!f.parent;
  const heads = useMemo(() => users.filter((u) => u.status === 'active').sort((a, b) => a.name.localeCompare(b.name)), [users]);

  const submit = () => {
    set({ tried: true });
    if (!valid) return;
    const id = `d-${Date.now().toString(36)}`;
    const name = f.name.trim();
    dispatch({ type: 'erp/dept.add', dept: { id, name, code, parent: f.parent, head: f.head || null, location: f.location.trim() } });
    toast(t('adminOrg.toast.added', { name }));
    onCreated(id, f.parent);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={520}
      title={t('adminOrg.add.title')}
      subtitle={t('adminOrg.add.subtitle')}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('adminOrg.add.cancel')}
          </Btn>
          <Btn onClick={submit} disabled={f.tried && !valid}>
            {t('adminOrg.add.create')}
          </Btn>
        </>
      }
    >
      <div
        className="space-y-4"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
            e.preventDefault();
            submit();
          }
        }}
      >
        <Field label={t('adminOrg.add.name')}>
          <input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('adminOrg.add.namePlaceholder')} aria-invalid={f.tried && !!errors.name} className={cx(inputCls, f.tried && errors.name && errCls)} />
          {f.tried && errors.name && <span className="mt-1 block text-[11.5px] font-medium text-[#c43d3d]">{errors.name}</span>}
        </Field>
        <div className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
          <Field label={t('adminOrg.add.code')}>
            <input value={code} onChange={(e) => set({ code: e.target.value.toUpperCase(), codeTouched: true })} aria-invalid={!!(code && errors.code)} className={cx(inputCls, 'font-mono', (f.tried || f.codeTouched || clash) && errors.code && errCls)} />
          </Field>
          <Field label={t('adminOrg.add.parent')}>
            <select
              value={f.parent}
              onChange={(e) => {
                const parent = e.target.value;
                set({ parent, ...(f.locationTouched ? {} : { location: deptById[parent]?.location || '' }) });
              }}
              className={inputCls}
            >
              <DeptOptions departments={departments} selected={f.parent} />
            </select>
          </Field>
        </div>
        <span className={cx('-mt-2 block text-[11.5px]', (f.tried || f.codeTouched || clash) && errors.code ? 'font-medium text-[#c43d3d]' : 'text-ink-4')}>{(f.tried || f.codeTouched || clash) && errors.code ? errors.code : t('adminOrg.add.codeHint')}</span>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('adminOrg.add.head')}>
            <select value={f.head} onChange={(e) => set({ head: e.target.value })} className={inputCls}>
              <option value="">{t('adminOrg.add.noHead')}</option>
              {heads.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('adminOrg.add.location')}>
            <input value={f.location} onChange={(e) => set({ location: e.target.value, locationTouched: true })} className={inputCls} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
