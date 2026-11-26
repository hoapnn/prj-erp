// Line items with products from the shared catalogue, per-line discount and VAT, and totals.
// Used by any document with lines (sales orders; later invoices, purchase orders).
import { Plus, Trash2 } from 'lucide-react';
import { VAT_RATES, vatRate } from '../platform/data/vn';
import { fmtMoney } from '../platform/format';
import { useI18n } from '../platform/i18n';
import { useMasterData } from '../platform/store';
import { cx, inputCls } from './ui';

let seq = 0;
export const newLine = (p) => ({ id: `l${Date.now().toString(36)}${seq++}`, product: p?.id || null, name: p?.name || '', unit: p?.unit || 'unit', qty: 1, price: p?.price || 0, discount: 0, vat: p?.vat ?? '10' });
export const lineNet = (l) => (Number(l.qty) || 0) * (Number(l.price) || 0) * (1 - (Number(l.discount) || 0) / 100);

export function lineTotals(lines) {
  let net = 0;
  let vat = 0;
  const byRate = {};
  for (const l of lines) {
    const n = lineNet(l);
    const v = n * vatRate(l.vat);
    net += n;
    vat += v;
    const k = l.vat === 'exempt' ? 'exempt' : `${l.vat}%`;
    byRate[k] = (byRate[k] || 0) + v;
  }
  return { net, vat, total: net + vat, byRate };
}
export const linesValid = (lines) => lines.length > 0 && lines.every((l) => String(l.name).trim() && Number(l.qty) > 0 && Number(l.price) >= 0 && Number(l.discount) >= 0 && Number(l.discount) <= 100);

/**
 * catalog: what the item picker offers (defaults to the shared product catalogue); catalogKey: the line field that
 * keeps the picked id ('product' for sales documents, 'item' for purchase orders that point at stock items).
 */
export function LinesEditor({ lines, onChange, currency, editable = true, extraColumn, catalog, catalogKey = 'product' }) {
  const { t } = useI18n();
  const md = useMasterData();
  const set = (id, patch) => onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const options = catalog || md.products.filter((p) => p.active);
  const pick = (id, pid) => {
    const p = options.find((x) => x.id === pid);
    set(id, p ? { [catalogKey]: p.id, name: p.name, unit: p.unit, price: p.price, ...(p.vat != null ? { vat: p.vat } : {}) } : { [catalogKey]: null });
  };
  const box = cx(inputCls, '!h-9 !px-2');
  return (
    <div>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-black/[.05]">
        <table className={cx('w-full text-left text-[12.5px]', editable ? 'min-w-[760px]' : 'min-w-[520px]')}>
          <thead className="bg-soft text-[11px] font-bold uppercase tracking-wide text-ink-4">
            <tr>
              <th className="px-3 py-2">{t('ui.lines.item')}</th>
              <th className={cx('px-2 py-2', editable ? 'w-[84px]' : 'w-[64px]')}>{t('ui.lines.qty')}</th>
              <th className={cx('px-2 py-2', editable ? 'w-[124px]' : 'w-[90px]')}>{t('ui.lines.price')}</th>
              <th className={cx('px-2 py-2', editable ? 'w-[76px]' : 'w-[56px]')}>{t('ui.lines.discount')}</th>
              <th className={cx('px-2 py-2', editable ? 'w-[112px]' : 'w-[64px]')}>{t('ui.lines.vat')}</th>
              {extraColumn && <th className="w-[80px] px-2 py-2">{extraColumn.label}</th>}
              <th className={cx('px-2 py-2 text-right', editable ? 'w-[124px]' : 'w-[96px]')}>{t('ui.lines.amount')}</th>
              <th className="w-[36px]" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-t border-black/[.05] align-top">
                <td className="px-3 py-2">
                  {editable ? (
                    <>
                      <select aria-label={t('ui.lines.product')} value={l[catalogKey] || ''} onChange={(e) => pick(l.id, e.target.value)} className={cx(inputCls, '!h-9')}>
                        <option value="">{t('ui.lines.custom')}</option>
                        {options.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </option>
                        ))}
                      </select>
                      <input aria-label={t('ui.lines.description')} value={l.name} onChange={(e) => set(l.id, { name: e.target.value })} className={cx(inputCls, '!mt-1.5 !h-9')} />
                    </>
                  ) : (
                    <span className="block pt-1.5 font-semibold text-ink">{l.name}</span>
                  )}
                  <span className="mt-1 block text-[11px] text-ink-4">{t('ui.lines.per', { unit: l.unit })}</span>
                </td>
                {['qty', 'price', 'discount'].map((k) => (
                  <td key={k} className="px-2 py-2">
                    {editable ? <input aria-label={t(`ui.lines.${k}`)} type="number" min="0" value={l[k]} onChange={(e) => set(l.id, { [k]: e.target.value })} className={box} /> : <span className="block pt-1.5 tabular-nums">{k === 'price' ? fmtMoney(l.price, currency) : k === 'discount' ? (l.discount ? `${l.discount}%` : '—') : Number(l.qty).toLocaleString('en-US')}</span>}
                  </td>
                ))}
                <td className="px-2 py-2">
                  {editable ? (
                    <select aria-label={t('ui.lines.vat')} value={l.vat} onChange={(e) => set(l.id, { vat: e.target.value })} className={box}>
                      {VAT_RATES.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="block pt-1.5">{VAT_RATES.find((v) => v.value === String(l.vat))?.label}</span>
                  )}
                </td>
                {extraColumn && <td className="px-2 py-2 pt-3.5 tabular-nums text-ink-3">{extraColumn.render(l)}</td>}
                <td className="px-2 py-2 pt-3.5 text-right font-semibold tabular-nums text-ink">{fmtMoney(lineNet(l), currency)}</td>
                <td className="py-2 pr-2 pt-3">
                  {editable && lines.length > 1 && (
                    <button type="button" aria-label={t('ui.lines.remove')} onClick={() => onChange(lines.filter((x) => x.id !== l.id))} className="grid h-7 w-7 place-items-center rounded-full text-ink-4 hover:bg-black/5 hover:text-ink">
                      <Trash2 size={13} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editable && (
        <button type="button" onClick={() => onChange([...lines, newLine()])} className="mt-2 flex items-center gap-1.5 rounded-full px-2 py-1 text-[12.5px] font-semibold text-brand-700 hover:bg-brand-50">
          <Plus size={14} /> {t('ui.lines.add')}
        </button>
      )}
    </div>
  );
}

export function TotalsBox({ lines, currency }) {
  const { t } = useI18n();
  const x = lineTotals(lines);
  return (
    <div className="rounded-2xl bg-soft p-4 text-[13px]">
      <div className="flex justify-between py-1 text-ink-3">
        <span>{t('ui.lines.subtotal')}</span>
        <span className="tabular-nums">{fmtMoney(x.net, currency)}</span>
      </div>
      {Object.entries(x.byRate).map(([k, v]) => (
        <div key={k} className="flex justify-between py-1 text-ink-3">
          <span>{k === 'exempt' ? t('ui.lines.vatExempt') : t('ui.lines.vatRate', { rate: k })}</span>
          <span className="tabular-nums">{fmtMoney(v, currency)}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t border-black/[.06] pt-2 text-[15px] font-bold text-ink">
        <span>{t('ui.lines.total')}</span>
        <span className="tabular-nums">{fmtMoney(x.total, currency)}</span>
      </div>
    </div>
  );
}
