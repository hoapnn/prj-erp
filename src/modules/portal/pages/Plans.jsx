// Plans and price book: seat price per module for each plan (VND per seat per month), yearly pricing, coupons.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { MODULES } from '../../../platform/data/erp';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import { Btn, Card, CardTitle, PageHeader, Reveal, cx } from '../../../ui/ui';
import { CouponModal } from '../components/Modals';
import { ModuleChip, Tag, emptyCls, vnd } from '../components/parts';

export default function Plans() {
  const { t } = useI18n();
  const { vvs, tenants, dispatch, access } = useVvs();
  const { toast } = useUi();
  const [coupon, setCoupon] = useState(false);
  const edit = access.can('portal', 'plans', 'edit');
  const onPlan = (p) => vvs.subscriptions.filter((s) => s.plan === p && s.status !== 'cancelled').length;
  const setPrice = (plan, module, v) => {
    const n = Math.max(0, Math.round(Number(v) || 0));
    if (n === vvs.prices[plan][module]) return;
    dispatch({ type: 'vvs/price.set', plan, module, amount: n });
    toast(t('portal.plans.priceSaved', { plan: vvs.plans.find((p) => p.id === plan)?.name, module: t(`portal.moduleName.${module}`), price: vnd(n) }));
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('portal.eyebrow')} title={t('portal.plans.title')} subtitle={t('portal.plans.subtitle', { vat: vvs.settings.vatPct, months: vvs.settings.yearlyMonths })} />
      <Reveal i={1} className="mt-5 grid gap-3 md:grid-cols-3">
        {vvs.plans.map((p) => (
          <Card key={p.id} className="p-5" data-plan={p.id}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[17px] font-bold tracking-[-0.02em] text-ink">{p.name}</p>
              <Tag tone="blue">{t('portal.plans.onPlan', { count: onPlan(p.id) })}</Tag>
            </div>
            <p className="mt-1 text-[12.5px] text-ink-3">{p.note}</p>
            <p className="mt-3 text-[12px] text-ink-4">{p.seatLimit ? t('portal.plans.limit', { n: p.seatLimit }) : t('portal.plans.noLimit')}</p>
            <p className="mt-1 text-[12px] text-ink-4">{t('portal.plans.from', { price: vnd(Math.min(...Object.values(vvs.prices[p.id]).filter((x) => x > 0))) })}</p>
          </Card>
        ))}
      </Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="p-5">
          <CardTitle title={t('portal.plans.book')} subtitle={edit ? t('portal.plans.bookSub') : t('portal.plans.bookRead')} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[12.5px]" data-table="prices">
              <thead>
                <tr className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                  <th className="py-2 pr-2">{t('portal.module')}</th>
                  {vvs.plans.map((p) => <th key={p.id} className="py-2 pr-2 text-right">{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {MODULES.map((m) => (
                  <tr key={m.id} className="border-t border-black/[.05]">
                    <td className="py-2 pr-2"><span className="flex items-center gap-2 font-semibold text-ink"><ModuleChip id={m.id} size={24} /> {t(`portal.moduleName.${m.id}`)}</span></td>
                    {vvs.plans.map((p) => (
                      <td key={p.id} className="py-2 pr-2 text-right">
                        {m.id === 'admin' ? <span className="text-ink-4">{t('portal.included')}</span> : edit ? (
                          <input key={`${p.id}-${m.id}-${vvs.prices[p.id][m.id]}`} type="number" min={0} step={10000} defaultValue={vvs.prices[p.id][m.id]} onBlur={(e) => setPrice(p.id, m.id, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label={`${p.name} ${m.name}`} className="h-8 w-[112px] rounded-lg bg-white px-2 text-right tabular-nums ring-1 ring-black/[.06] focus:ring-2 focus:ring-brand-300" />
                        ) : <span className="tabular-nums">{vnd(vvs.prices[p.id][m.id])}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11.5px] text-ink-4">{t('portal.plans.bookNote', { months: vvs.settings.yearlyMonths })}</p>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-4">
        <Card className="p-5">
          <CardTitle title={t('portal.plans.coupons')} subtitle={t('portal.plans.couponsSub')} right={edit && <Btn variant="soft" icon={Plus} onClick={() => setCoupon(true)}>{t('portal.plans.couponNew')}</Btn>} />
          {vvs.coupons.length === 0 ? <p className={emptyCls}>{t('portal.plans.noCoupons')}</p> : (
            <ul className="divide-y divide-black/[.05]" data-list="coupons">
              {vvs.coupons.map((c) => {
                const using = vvs.subscriptions.filter((s) => s.coupon === c.code).map((s) => tenants.find((x) => x.id === s.tenantId)?.name).filter(Boolean);
                const expired = c.until < vvs.asOf;
                return (
                  <li key={c.code} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">{c.code} <Tag tone={expired ? 'grey' : 'green'}>−{c.pct}%</Tag></span>
                      <span className="block text-[11.5px] text-ink-4">{c.note || '—'} · {t('portal.plans.couponTerms', { months: c.months, date: fmtDay(c.until) })}{using.length ? ` · ${using.join(', ')}` : ''}</span>
                    </span>
                    {edit && <button type="button" disabled={using.length > 0} onClick={() => dispatch({ type: 'vvs/coupon.remove', code: c.code })} aria-label={`${t('portal.remove')} ${c.code}`} className={cx('grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-soft', using.length && 'opacity-30')}><Trash2 size={14} /></button>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </Reveal>
      <CouponModal open={coupon} onClose={() => setCoupon(false)} />
    </div>
  );
}
