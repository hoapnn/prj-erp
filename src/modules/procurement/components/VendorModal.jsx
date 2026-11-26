// Add or edit a vendor: the supplier record lives in the shared partner directory, terms live in Purchasing.
import { useEffect, useState } from 'react';
import { PROVINCES } from '../../../platform/data/vn';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { useProcActions } from '../store';

export default function VendorModal({ open, onClose, vendor }) {
  const { t } = useI18n();
  const act = useProcActions();
  const md = useMasterData();
  const [f, setF] = useState(null);
  useEffect(() => {
    if (!open) return;
    setF(vendor ? { id: vendor.id, name: vendor.name, taxCode: vendor.taxCode || '', province: vendor.address?.province || '', ...vendor.info, terms: String(vendor.info.terms), leadDays: String(vendor.info.leadDays) } : { name: '', taxCode: '', province: '', category: '', terms: '30', leadDays: '7', contact: '', email: '', phone: '' });
  }, [open, vendor?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const existing = !f.id && f.name.trim() && md.partnerByName(f.name);
  const save = () => {
    if (!f.name.trim()) return;
    act.saveVendor(f);
    onClose();
  };
  const input = (k, extra = {}) => <input value={f[k]} onChange={set(k)} aria-label={t(`procurement.vendor.${k}`)} className={inputCls} {...extra} />;
  return (
    <Modal open={open} onClose={onClose} width={620} title={vendor ? t('procurement.vendor.edit', { name: vendor.name }) : t('procurement.vendor.new')} footer={<Btn disabled={!f.name.trim()} onClick={save}>{t('procurement.save')}</Btn>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label={t('procurement.vendor.name')} hint={existing && !existing.roles.includes('supplier') ? t('procurement.vendor.exists') : null}>{input('name')}</Field>
        </div>
        <Field label={t('procurement.vendor.taxCode')}>{input('taxCode', { inputMode: 'numeric' })}</Field>
        <Field label={t('procurement.vendor.province')}>
          <select value={f.province} onChange={set('province')} className={inputCls} aria-label={t('procurement.vendor.province')}>
            <option value="">—</option>
            {PROVINCES.map((p) => <option key={p}>{p}</option>)}
            {f.province && !PROVINCES.includes(f.province) && <option>{f.province}</option>}
          </select>
        </Field>
        <Field label={t('procurement.vendor.category')}>{input('category')}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('procurement.vendor.terms')}>{input('terms', { type: 'number', min: 0 })}</Field>
          <Field label={t('procurement.vendor.leadDays')}>{input('leadDays', { type: 'number', min: 0 })}</Field>
        </div>
        <Field label={t('procurement.vendor.contact')}>{input('contact')}</Field>
        <Field label={t('procurement.vendor.phone')}>{input('phone', { type: 'tel' })}</Field>
        <div className="sm:col-span-2">
          <Field label={t('procurement.vendor.email')}>{input('email', { type: 'email' })}</Field>
        </div>
      </div>
    </Modal>
  );
}
