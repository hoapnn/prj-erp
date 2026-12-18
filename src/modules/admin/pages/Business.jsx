// Business settings shared by every module: currency, VAT, the discount limit that needs approval,
// and document numbering (customers, suppliers, products, quotes…).
import { Hash, Landmark } from 'lucide-react';
import { useState } from 'react';
import { VAT_RATES } from '../../../platform/data/vn';
import { formatNumber } from '../../../platform/data/masterdata';
import { useI18n } from '../../../platform/i18n';
import { useMasterData, useStore, useUi } from '../../../platform/store';
import { Card, CardTitle, Field, PageHeader, Reveal, cx, inputCls } from '../../../ui/ui';
import { useAdminCan } from '../components/common';

const CURRENCIES = ['VND', 'USD', 'EUR'];

/** Number input that saves on blur / Enter */
function NumberField({ label, value, min = 0, max, disabled, onSave, suffix }) {
  const [v, setV] = useState(String(value ?? ''));
  const commit = () => {
    const n = Math.min(max ?? Infinity, Math.max(min, Number(v) || 0));
    setV(String(n));
    if (n !== Number(value)) onSave(n);
  };
  return (
    <Field label={label}>
      <div className="relative">
        <input type="number" disabled={disabled} min={min} max={max} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label={label} className={cx(inputCls, suffix && 'pr-14')} />
        {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[12px] text-ink-4">{suffix}</span>}
      </div>
    </Field>
  );
}

export default function Business() {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const md = useMasterData();
  const can = useAdminCan();
  const editable = can('org', 'edit');
  const b = md.business;
  const setB = (patch) => {
    dispatch({ type: 'md/business.update', patch });
    toast(t('adminBusiness.saved'));
  };
  const setSeq = (kind, patch) => {
    dispatch({ type: 'md/seq.update', kind, patch });
    toast(t('adminBusiness.saved'));
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-14 pt-[26px] sm:px-6">
      <PageHeader eyebrow={t('adminBusiness.eyebrow')} title={t('adminBusiness.title')} subtitle={t('adminBusiness.subtitle')} />
      {!editable && <p className="mt-4 rounded-xl bg-soft px-3 py-2 text-[12.5px] text-ink-3">{t('adminBusiness.readOnly')}</p>}
      <Reveal i={1} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('adminBusiness.money')} subtitle={t('adminBusiness.moneySub')} right={<Landmark size={16} className="text-ink-4" />} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label={t('adminBusiness.currency')}>
              <select disabled={!editable} value={b.currency} onChange={(e) => setB({ currency: e.target.value, currencies: [...new Set([e.target.value, ...b.currencies])] })} className={inputCls}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label={t('adminBusiness.vat')}>
              <select disabled={!editable} value={b.vat} onChange={(e) => setB({ vat: e.target.value })} className={inputCls}>
                {VAT_RATES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label={t('adminBusiness.quoteCurrencies')}>
            <div className="flex flex-wrap gap-2">
              {CURRENCIES.map((c) => (
                <label key={c} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12.5px] font-semibold text-ink-2 shadow-chip">
                  <input type="checkbox" disabled={!editable || c === b.currency} checked={b.currencies.includes(c)} onChange={(e) => setB({ currencies: e.target.checked ? [...b.currencies, c] : b.currencies.filter((x) => x !== c) })} />
                  {c}
                </label>
              ))}
            </div>
          </Field>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {b.currencies
              .filter((c) => c !== 'VND')
              .map((c) => (
                <NumberField key={c} label={t('adminBusiness.fx', { c })} value={b.fx?.[c] || 0} disabled={!editable} onSave={(n) => setB({ fx: { ...b.fx, [c]: n } })} suffix="VND" />
              ))}
          </div>
        </Card>

        <Card className="p-5">
          <CardTitle title={t('adminBusiness.sales')} subtitle={t('adminBusiness.salesSub')} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <NumberField label={t('adminBusiness.discount')} value={b.discountApproval} max={100} disabled={!editable} onSave={(n) => setB({ discountApproval: n })} suffix="%" />
            <NumberField label={t('adminBusiness.validity')} value={b.quoteValidDays} min={1} max={365} disabled={!editable} onSave={(n) => setB({ quoteValidDays: n })} suffix={t('adminBusiness.days')} />
          </div>
          <p className="mt-3 text-[12px] text-ink-4">{t('adminBusiness.discountHint', { n: b.discountApproval })}</p>
        </Card>
      </Reveal>

      <Reveal i={2} className="mt-5">
        <Card className="p-5">
          <CardTitle title={t('adminBusiness.numbering')} subtitle={t('adminBusiness.numberingSub')} right={<Hash size={16} className="text-ink-4" />} />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  <th className="py-2 pr-3">{t('adminBusiness.document')}</th>
                  <th className="py-2 pr-3">{t('adminBusiness.prefix')}</th>
                  <th className="py-2 pr-3">{t('adminBusiness.digits')}</th>
                  <th className="py-2 pr-3">{t('adminBusiness.next')}</th>
                  <th className="py-2">{t('adminBusiness.preview')}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(md.sequences).map(([kind, seq]) => (
                  <tr key={kind} className="border-t border-black/[.05]">
                    <td className="py-2 pr-3 font-semibold text-ink">{t(`adminBusiness.kinds.${kind}`)}</td>
                    <td className="py-2 pr-3">
                      <input key={seq.prefix} disabled={!editable} defaultValue={seq.prefix} onBlur={(e) => e.target.value !== seq.prefix && setSeq(kind, { prefix: e.target.value })} aria-label={`${kind} prefix`} className={cx(inputCls, '!h-9 !w-[150px]')} />
                    </td>
                    <td className="py-2 pr-3">
                      <input key={seq.pad} type="number" min={1} max={8} disabled={!editable} defaultValue={seq.pad} onBlur={(e) => Number(e.target.value) !== seq.pad && setSeq(kind, { pad: Math.min(8, Math.max(1, Number(e.target.value) || 4)) })} aria-label={`${kind} digits`} className={cx(inputCls, '!h-9 !w-[72px]')} />
                    </td>
                    <td className="py-2 pr-3">
                      <input key={seq.next} type="number" min={seq.next} disabled={!editable} defaultValue={seq.next} onBlur={(e) => Number(e.target.value) > seq.next && setSeq(kind, { next: Number(e.target.value) })} aria-label={`${kind} next number`} className={cx(inputCls, '!h-9 !w-[96px]')} />
                    </td>
                    <td className="py-2 font-mono text-[12.5px] text-ink-2">{formatNumber(seq, seq.next)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11.5px] text-ink-4">{t('adminBusiness.numberingHint')}</p>
        </Card>
      </Reveal>
    </div>
  );
}
