import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { VAT_RATES } from '../../../platform/data/vn';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import '../messages.more';
import { Btn, PageHeader, Reveal, Toggle, cx, inputCls } from '../../../ui/ui';

export default function PriceList() {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const can = access.can('sales', 'products', 'edit');
  const [f, setF] = useState({ name: '', unit: 'unit', price: '', vat: md.business.vat });
  const add = () => {
    if (!f.name.trim() || !(Number(f.price) >= 0)) return;
    md.addProduct({ name: f.name.trim(), unit: f.unit.trim() || 'unit', price: Number(f.price), vat: f.vat });
    setF((s) => ({ ...s, name: '', price: '' }));
  };
  const box = cx(inputCls, '!h-9');
  const [q, setQ] = useState('');
  const sq = stripAccents(q.trim().toLowerCase());
  const shown = md.products.filter((p) => !sq || stripAccents(`${p.code} ${p.name}`.toLowerCase()).includes(sq));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.products.eyebrow')} title={t('sales.products.title')} subtitle={t('sales.products.subtitle')} />
      {!can && <p className="mt-4 rounded-xl bg-soft px-3 py-2 text-[12.5px] text-ink-3">{t('sales.products.readOnly')}</p>}
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <ExportBtn filename="price-list.csv" rows={shown} columns={[{ label: 'Code', get: (p) => p.code }, { label: t('sales.products.name'), get: (p) => p.name }, { label: t('sales.products.unit'), get: (p) => p.unit }, { label: t('sales.products.price'), get: (p) => p.price }, { label: t('sales.products.vat'), get: (p) => p.vat }, { label: t('sales.products.active'), get: (p) => (p.active ? 1 : 0) }]} />
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('sales.products.search')} aria-label={t('sales.products.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4 overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
        <table className="w-full min-w-[720px] text-left text-[12.5px]">
          <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
            <tr>
              <th className="px-4 py-3">Code</th>
              {['name', 'unit', 'price', 'vat', 'active'].map((k) => (
                <th key={k} className="px-3 py-3">
                  {t(`sales.products.${k}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className="border-t border-black/[.05] bg-white/60">
                <td className="px-4 py-2 font-mono text-[12px] text-ink-3">{p.code}</td>
                <td className="px-3 py-2 font-semibold text-ink">{p.name}</td>
                <td className="px-3 py-2 text-ink-3">{p.unit}</td>
                <td className="px-3 py-2">
                  {can ? <input key={p.price} type="number" min="0" defaultValue={p.price} aria-label={`${p.name} price`} onBlur={(e) => Number(e.target.value) !== p.price && md.updateProduct(p.id, { price: Number(e.target.value) || 0 })} className={cx(box, '!w-[130px]')} /> : <span className="tabular-nums">{fmtMoney(p.price, p.currency)}</span>}
                </td>
                <td className="px-3 py-2">
                  {can ? (
                    <select value={p.vat} aria-label={`${p.name} VAT`} onChange={(e) => md.updateProduct(p.id, { vat: e.target.value })} className={cx(box, '!w-[104px]')}>
                      {VAT_RATES.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    VAT_RATES.find((v) => v.value === String(p.vat))?.label
                  )}
                </td>
                <td className="px-3 py-2">{can ? <Toggle checked={p.active} onChange={(v) => md.updateProduct(p.id, { active: v })} label={`${p.name} for sale`} /> : p.active ? '✓' : '—'}</td>
              </tr>
            ))}
            {can && (
              <tr className="border-t border-black/[.05]">
                <td className="px-4 py-2 font-mono text-[12px] text-ink-4">{md.peekCode('product')}</td>
                <td className="px-3 py-2">
                  <input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder={t('sales.products.name')} aria-label={t('sales.products.name')} className={box} />
                </td>
                <td className="px-3 py-2">
                  <input value={f.unit} onChange={(e) => setF((s) => ({ ...s, unit: e.target.value }))} aria-label={t('sales.products.unit')} className={cx(box, '!w-[120px]')} />
                </td>
                <td className="px-3 py-2">
                  <input type="number" min="0" value={f.price} onChange={(e) => setF((s) => ({ ...s, price: e.target.value }))} aria-label={t('sales.products.price')} className={cx(box, '!w-[130px]')} />
                </td>
                <td className="px-3 py-2">
                  <select value={f.vat} onChange={(e) => setF((s) => ({ ...s, vat: e.target.value }))} aria-label={t('sales.products.vat')} className={cx(box, '!w-[104px]')}>
                    {VAT_RATES.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <Btn variant="soft" icon={Plus} disabled={!f.name.trim() || f.price === ''} onClick={add}>
                    {t('sales.products.add')}
                  </Btn>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Reveal>
    </div>
  );
}
