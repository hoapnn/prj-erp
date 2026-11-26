// Ask for something to be bought. Lines can be stocked items (from Inventory) or anything else.
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TODAY_ISO, addDays } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { Btn, Field, Modal, cx, inputCls } from '../../../ui/ui';
import { useProc, useProcActions, useVendors } from '../store';

const line = (it) => ({ id: `rl${Math.random().toString(36).slice(2, 8)}`, item: it?.id || '', name: it?.name || '', unit: it?.unit || 'unit', qty: it ? String(Math.max(1, (it.reorder || 0) * 2 - (it.onHand || 0))) : '', price: it ? String(it.cost) : '' });

export default function RequestModal({ open, onClose, request, restock, onSaved }) {
  const { t } = useI18n();
  const act = useProcActions();
  const vendors = useVendors();
  const items = useProc((s) => s.catalog.items).filter((i) => i.active);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    const it = restock && items.find((i) => i.id === restock);
    setF(request ? { ...request, lines: request.lines.map((l) => ({ ...l, item: l.item || '', qty: String(l.qty), price: String(l.price) })) } : { title: it ? t('procurement.request.restockTitle', { name: it.name }) : '', neededBy: addDays(TODAY_ISO, 7), vendor: '', note: '', source: it ? 'reorder' : 'manual', lines: [line(it)] });
    setErr('');
  }, [open, request?.id, restock]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setLine = (id, k) => (e) => {
    const v = e.target.value;
    setF((s) => ({
      ...s,
      lines: s.lines.map((l) => {
        if (l.id !== id) return l;
        if (k !== 'item') return { ...l, [k]: v };
        const it = items.find((i) => i.id === v);
        return it ? { ...l, item: it.id, name: it.name, unit: it.unit, price: String(it.cost) } : { ...l, item: '' };
      }),
    }));
  };
  const save = (submit) => {
    const r = act.saveRequest(f, submit);
    if (r.error) return setErr(t('procurement.request.incomplete'));
    onSaved?.(r.request);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      width={720}
      title={request ? t('procurement.request.edit', { number: request.number }) : t('procurement.request.new')}
      footer={
        <>
          {err && <p className="mr-auto text-[12.5px] font-semibold text-red-600">{err}</p>}
          <Btn variant="soft" onClick={() => save(false)}>{t('procurement.request.saveDraft')}</Btn>
          <Btn onClick={() => save(true)}>{t('procurement.request.submit')}</Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label={t('procurement.request.title')}>
            <input value={f.title} onChange={set('title')} className={inputCls} aria-label={t('procurement.request.title')} />
          </Field>
        </div>
        <Field label={t('procurement.request.neededBy')}>
          <input type="date" value={f.neededBy} onChange={set('neededBy')} className={inputCls} />
        </Field>
        <Field label={t('procurement.request.vendor')}>
          <select value={f.vendor} onChange={set('vendor')} className={inputCls}>
            <option value="">{t('procurement.request.any')}</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('procurement.request.note')}>
            <input value={f.note} onChange={set('note')} className={inputCls} />
          </Field>
        </div>
      </div>
      <p className="mb-2 mt-5 text-[12px] font-semibold text-ink-2">{t('procurement.request.lines')}</p>
      <div className="space-y-2">
        {f.lines.map((l) => (
          <div key={l.id} className="grid grid-cols-[1fr_76px_36px] items-start gap-2 sm:grid-cols-[1fr_84px_110px_36px]">
            <div className="space-y-1.5">
              <select value={l.item} onChange={setLine(l.id, 'item')} className={inputCls} aria-label={t('procurement.request.item')}>
                <option value="">{t('procurement.request.custom')}</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.name}</option>)}
              </select>
              {!l.item && <input value={l.name} onChange={setLine(l.id, 'name')} placeholder={t('procurement.request.name')} aria-label={t('procurement.request.name')} className={inputCls} />}
            </div>
            <input type="number" min="0" value={l.qty} onChange={setLine(l.id, 'qty')} placeholder={t('procurement.request.qty')} aria-label={t('procurement.request.qty')} className={inputCls} />
            <input type="number" min="0" step="any" value={l.price} onChange={setLine(l.id, 'price')} placeholder={t('procurement.request.price')} aria-label={t('procurement.request.price')} className={cx(inputCls, 'col-span-2 col-start-1 row-start-2 sm:col-span-1 sm:col-start-auto sm:row-start-auto')} />
            <button type="button" onClick={() => setF((s) => ({ ...s, lines: s.lines.length > 1 ? s.lines.filter((x) => x.id !== l.id) : s.lines }))} className="grid h-[38px] w-9 place-items-center rounded-xl text-ink-3 hover:bg-black/5" aria-label={t('procurement.request.removeLine')}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setF((s) => ({ ...s, lines: [...s.lines, line()] }))} className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-700 hover:underline">
        <Plus size={14} /> {t('procurement.request.addLine')}
      </button>
    </Modal>
  );
}
