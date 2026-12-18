// Create or edit a warehouse. The default warehouse receives stock taken out by Sales deliveries.
import { useEffect, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { Btn, Field, Modal, Toggle, inputCls } from '../../../ui/ui';
import { useInvActions } from '../store';

const BLANK = { code: '', name: '', address: '', isDefault: false, active: true };

export default function WarehouseModal({ open, onClose, warehouse }) {
  const { t } = useI18n();
  const act = useInvActions();
  const [f, setF] = useState(BLANK);
  useEffect(() => {
    if (open) setF(warehouse ? { ...BLANK, ...warehouse } : BLANK);
  }, [open, warehouse]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => {
    if (!f.name.trim()) return;
    act.saveWarehouse({ ...f, name: f.name.trim(), code: f.code.trim() || f.name.trim().slice(0, 4).toUpperCase() });
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={warehouse ? t('inventory.warehouse.edit') : t('inventory.warehouse.new')}
      width={480}
      footer={
        <>
          <Btn variant="soft" onClick={onClose}>{t('inventory.cancel')}</Btn>
          <Btn onClick={save} disabled={!f.name.trim()}>{t('inventory.save')}</Btn>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('inventory.warehouse.name')}>
          <input value={f.name} onChange={set('name')} className={inputCls} autoFocus />
        </Field>
        <Field label={t('inventory.warehouse.code')}>
          <input value={f.code} onChange={set('code')} className={inputCls} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('inventory.warehouse.address')}>
            <input value={f.address} onChange={set('address')} className={inputCls} />
          </Field>
        </div>
        <Toggle checked={f.isDefault} onChange={(v) => setF((s) => ({ ...s, isDefault: v }))} label={t('inventory.warehouse.default')} />
        <Toggle checked={f.active} onChange={(v) => setF((s) => ({ ...s, active: v }))} label={t('inventory.warehouse.active')} />
      </div>
    </Modal>
  );
}
