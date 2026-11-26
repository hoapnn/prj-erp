// Record a receipt, an issue or a transfer. Issues and transfers are refused when the stock is not there.
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TODAY_ISO, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { Btn, Field, Modal, Segmented, inputCls } from '../../../ui/ui';
import { qtyOf, useInv, useInvActions, useStock } from '../store';

const TYPES = ['receipt', 'issue', 'transfer'];
const line = () => ({ id: `l${Math.random().toString(36).slice(2, 8)}`, item: '', qty: '', cost: '' });
const BLANK = { type: 'receipt', date: TODAY_ISO, warehouse: '', from: '', to: '', partner: '', ref: '', note: '', lines: [line()] };

export default function MoveModal({ open, onClose, initialType = 'receipt' }) {
  const { t } = useI18n();
  const act = useInvActions();
  const md = useMasterData();
  const items = useInv((s) => s.items);
  const warehouses = useInv((s) => s.warehouses).filter((w) => w.active);
  const stock = useStock();
  const [f, setF] = useState(BLANK);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) {
      setF({ ...BLANK, type: TYPES.includes(initialType) ? initialType : 'receipt', warehouse: warehouses.find((w) => w.isDefault)?.id || warehouses[0]?.id || '', from: warehouses[0]?.id || '', to: warehouses[1]?.id || warehouses[0]?.id || '', lines: [line()] });
      setErr('');
    }
  }, [open, initialType]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const src = f.type === 'transfer' ? f.from : f.warehouse;
  const setLine = (id, k) => (e) => {
    const v = e.target.value;
    setF((s) => ({ ...s, lines: s.lines.map((l) => (l.id === id ? { ...l, [k]: v, ...(k === 'item' && f.type === 'receipt' ? { cost: items.find((i) => i.id === v)?.cost ?? '' } : {}) } : l)) }));
  };
  const save = () => {
    setErr('');
    const lines = f.lines.filter((l) => l.item && Number(l.qty) > 0);
    const base = { date: f.date, ref: f.ref.trim(), note: f.note.trim(), partner: f.partner.trim(), lines };
    const payload = f.type === 'transfer' ? { ...base, from: f.from, to: f.to } : { ...base, warehouse: f.warehouse };
    if (f.type === 'transfer' && f.from === f.to) return setErr(t('inventory.move.sameWarehouse'));
    const r = act.post(f.type, payload);
    if (r.error === 'noLines') return setErr(t('inventory.move.noLines'));
    if (r.error === 'short') return setErr(t('inventory.move.short', { item: items.find((i) => i.id === r.item)?.name || '' }));
    onClose();
  };
  const partnerLabel = f.type === 'receipt' ? t('inventory.move.supplier') : t('inventory.move.customer');
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('inventory.move.new')}
      width={680}
      footer={
        <>
          {err && <p className="mr-auto text-[12.5px] font-semibold text-red-600">{err}</p>}
          <Btn variant="soft" onClick={onClose}>{t('inventory.cancel')}</Btn>
          <Btn onClick={save} disabled={!f.lines.some((l) => l.item && Number(l.qty) > 0)}>{t('inventory.move.post')}</Btn>
        </>
      }
    >
      <Segmented value={f.type} onChange={(v) => setF((s) => ({ ...s, type: v }))} options={TYPES.map((v) => ({ value: v, label: t(`inventory.type.${v}`) }))} />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label={t('inventory.move.date')}>
          <input type="date" value={f.date} onChange={set('date')} className={inputCls} />
        </Field>
        {f.type === 'transfer' ? (
          <>
            <Field label={t('inventory.move.from')}>
              <select value={f.from} onChange={set('from')} className={inputCls}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
            <Field label={t('inventory.move.to')}>
              <select value={f.to} onChange={set('to')} className={inputCls}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
          </>
        ) : (
          <>
            <Field label={t('inventory.move.warehouse')}>
              <select value={f.warehouse} onChange={set('warehouse')} className={inputCls}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
            {f.type !== 'transfer' && (
              <Field label={partnerLabel}>
                <input value={f.partner} onChange={set('partner')} className={inputCls} />
              </Field>
            )}
          </>
        )}
        <Field label={t('inventory.move.ref')}>
          <input value={f.ref} onChange={set('ref')} placeholder={t('inventory.move.refHint')} className={inputCls} />
        </Field>
        <Field label={t('inventory.move.note')}>
          <input value={f.note} onChange={set('note')} className={inputCls} />
        </Field>
      </div>
      <div className="mt-5">
        <p className="mb-2 text-[12px] font-semibold text-ink-2">{t('inventory.move.lines')}</p>
        <div className="space-y-2">
          {f.lines.map((l) => {
            const it = items.find((i) => i.id === l.item);
            const have = it && src ? qtyOf(stock, it.id, src) : null;
            return (
              <div key={l.id} className="grid grid-cols-[1fr_96px_120px_36px] items-start gap-2">
                <div>
                  <select value={l.item} onChange={setLine(l.id, 'item')} className={inputCls} aria-label={t('inventory.move.item')}>
                    <option value="">{t('inventory.move.pickItem')}</option>
                    {items.filter((i) => i.active).map((i) => <option key={i.id} value={i.id}>{i.code} · {i.name}</option>)}
                  </select>
                  {f.type !== 'receipt' && it && <p className="mt-1 text-[11.5px] text-ink-4">{t('inventory.move.onHand', { qty: have, unit: it.unit })}</p>}
                </div>
                <input type="number" min="0" value={l.qty} onChange={setLine(l.id, 'qty')} placeholder={t('inventory.move.qty')} aria-label={t('inventory.move.qty')} className={inputCls} />
                {f.type === 'receipt' ? (
                  <input type="number" min="0" value={l.cost} onChange={setLine(l.id, 'cost')} placeholder={t('inventory.move.unitCost')} aria-label={t('inventory.move.unitCost')} className={inputCls} />
                ) : (
                  <span className="pt-2.5 text-[12px] text-ink-4">{it ? fmtMoney(it.cost * (Number(l.qty) || 0), md.business.currency) : ''}</span>
                )}
                <button type="button" onClick={() => setF((s) => ({ ...s, lines: s.lines.length > 1 ? s.lines.filter((x) => x.id !== l.id) : s.lines }))} className="grid h-[38px] w-9 place-items-center rounded-xl text-ink-3 hover:bg-black/5" aria-label={t('inventory.move.removeLine')}>
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
        <button type="button" onClick={() => setF((s) => ({ ...s, lines: [...s.lines, line()] }))} className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-700 hover:underline">
          <Plus size={14} /> {t('inventory.move.addLine')}
        </button>
      </div>
    </Modal>
  );
}

