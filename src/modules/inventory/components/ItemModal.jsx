// Create or edit an item. An item can point at a catalogue product, so a Sales delivery takes its stock out.
import { useEffect, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { Btn, Field, Modal, Toggle, inputCls } from '../../../ui/ui';
import { useInvActions } from '../store';

const BLANK = { code: '', name: '', category: '', unit: 'pc', reorder: 0, cost: 0, product: '', active: true };

export default function ItemModal({ open, onClose, item }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useInvActions();
  const [f, setF] = useState(BLANK);
  useEffect(() => {
    if (open) setF(item ? { ...BLANK, ...item, product: item.product || '' } : BLANK);
  }, [open, item]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => {
    if (!f.name.trim()) return;
    act.saveItem({ ...f, name: f.name.trim(), reorder: Number(f.reorder) || 0, cost: Number(f.cost) || 0, product: f.product || null });
    onClose();
  };
  const products = md.products.filter((p) => p.active !== false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item ? t('inventory.item.edit') : t('inventory.item.new')}
      width={520}
      footer={
        <>
          <Btn variant="soft" onClick={onClose}>{t('inventory.cancel')}</Btn>
          <Btn onClick={save} disabled={!f.name.trim()}>{t('inventory.save')}</Btn>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('inventory.item.name')}>
          <input value={f.name} onChange={set('name')} className={inputCls} autoFocus />
        </Field>
        <Field label={t('inventory.item.code')} hint={t('inventory.item.codeHint')}>
          <input value={f.code} onChange={set('code')} className={inputCls} />
        </Field>
        <Field label={t('inventory.item.category')}>
          <input value={f.category} onChange={set('category')} className={inputCls} />
        </Field>
        <Field label={t('inventory.item.unit')}>
          <input value={f.unit} onChange={set('unit')} className={inputCls} />
        </Field>
        <Field label={t('inventory.item.reorder')} hint={t('inventory.item.reorderHint')}>
          <input type="number" min="0" value={f.reorder} onChange={set('reorder')} className={inputCls} />
        </Field>
        <Field label={`${t('inventory.item.cost')} (${md.business.currency})`} hint={t('inventory.item.costHint')}>
          <input type="number" min="0" value={f.cost} onChange={set('cost')} className={inputCls} />
        </Field>
        <Field label={t('inventory.item.product')} hint={t('inventory.item.productHint')}>
          <select value={f.product} onChange={set('product')} className={inputCls}>
            <option value="">{t('inventory.item.notSold')}</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        <div className="flex items-end">
          <Toggle checked={f.active} onChange={(v) => setF((s) => ({ ...s, active: v }))} label={t('inventory.item.active')} />
        </div>
      </div>
    </Modal>
  );
}
