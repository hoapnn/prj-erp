// Commission on money collected (decision 65). Payments arrive from Finance; the rate is set in the CRM.
import { BadgePercent, Banknote, CircleDollarSign, Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { QUARTER_END, QUARTER_START, TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData, useStore as usePlatform } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Avatar, Card, CardTitle, Empty, PageHeader, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import { commissionActions, useCommission } from '../commission';

const PERIODS = {
  month: (d) => d.startsWith(TODAY_ISO.slice(0, 7)),
  quarter: (d) => d >= QUARTER_START && d <= QUARTER_END,
  year: (d) => d.startsWith(TODAY_ISO.slice(0, 4)),
};

export default function Commission({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const { state } = usePlatform();
  const { collections, rate, rates } = useCommission();
  const [period, setPeriod] = useState('quarter');
  const base = md.business.currency;
  const fx = md.business.fx || {};
  const toBase = (v, cur) => (cur === base ? v : base === 'VND' ? v * (fx[cur] || 1) : cur === 'VND' ? v / (fx[base] || 1) : v);
  const canEdit = access.can('crm', 'settings', 'manage');
  const financeOn = state.erp.modules.some((m) => m.id === 'finance' && m.licensed && m.enabled);
  const { owners } = access.scopeFor('crm');
  const rateOf = (id) => rates[id] ?? rate;

  const rows = useMemo(() => {
    const list = collections
      .filter((c) => c.owner && PERIODS[period](c.date) && (!owners || owners.has(c.owner)))
      .map((c) => {
        const net = toBase(c.net, c.currency);
        return { ...c, netBase: net, commission: (net * rateOf(c.owner)) / 100 };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
    const by = {};
    for (const c of list) {
      const r = (by[c.owner] ||= { id: c.owner, net: 0, commission: 0, count: 0 });
      r.net += c.netBase;
      r.commission += c.commission;
      r.count += 1;
    }
    return { list, reps: Object.values(by).sort((a, b) => b.commission - a.commission) };
  }, [collections, period, owners, rate, rates]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = (k) => rows.reps.reduce((s, r) => s + r[k], 0);
  const setRate = (v) => commissionActions(state.tenant.id).setRate(Math.max(0, Math.min(50, Number(v) || 0)));
  const setRepRate = (id, v) => commissionActions(state.tenant.id).setRepRate(id, v === '' ? null : Math.max(0, Math.min(50, Number(v) || 0)));

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('crm.commission.eyebrow')} title={t('crm.commission.title')} subtitle={t('crm.commission.subtitle', { rate })} actions={<Segmented size="sm" value={period} onChange={setPeriod} className="bg-[#f1f3f2]" options={Object.keys(PERIODS).map((k) => ({ value: k, label: t(`crm.commission.period.${k}`) }))} />} />
      {!financeOn && (
        <Reveal i={1} className="mt-4 flex items-start gap-2 rounded-xl bg-[#fdf3dc] px-3.5 py-2.5 text-[12.5px] text-[#8a560c]">
          <Info size={15} className="mt-0.5 shrink-0" />
          {t('crm.commission.noFinance')}
        </Reveal>
      )}
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kpi icon={Banknote} label={t('crm.commission.kCollected')} value={fmtMoney(total('net'), base)} />
        <Kpi icon={CircleDollarSign} label={t('crm.commission.kCommission')} value={fmtMoney(total('commission'), base)} />
        <Kpi icon={BadgePercent} label={t('crm.commission.kPayments')} value={rows.list.length} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.25fr]">
        <Card className="p-5">
          <CardTitle title={t('crm.commission.byRep')} />
          {canEdit && (
            <label className="mt-3 flex items-center gap-2 text-[12.5px] text-ink-3">
              {t('crm.commission.defaultRate')}
              <input type="number" min="0" max="50" step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} className={cx(inputCls, '!h-8 !w-[76px]')} aria-label={t('crm.commission.defaultRate')} />%
            </label>
          )}
          <div className="mt-3 space-y-1.5">
            {rows.reps.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('crm.commission.empty')}</p>}
            {rows.reps.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
                <Avatar name={personById(r.id)?.name || r.id} size={30} />
                <span className="min-w-[150px] flex-1 text-[12.5px]">
                  <b className="block truncate text-ink">{personById(r.id)?.name || r.id}</b>
                  <span className="text-ink-4">{t('crm.commission.collectedOf', { amount: fmtMoney(r.net, base), count: r.count })}</span>
                </span>
                <span className="ml-auto flex items-center gap-3">
                  {canEdit ? (
                    <span className="flex items-center gap-1 text-[12px] text-ink-4">
                      <input type="number" min="0" max="50" step="0.5" value={rates[r.id] ?? ''} placeholder={String(rate)} onChange={(e) => setRepRate(r.id, e.target.value)} className={cx(inputCls, '!h-8 !w-[64px]')} aria-label={t('crm.commission.repRate', { name: personById(r.id)?.name || r.id })} />%
                    </span>
                  ) : (
                    <span className="text-[12px] text-ink-4">{rateOf(r.id)}%</span>
                  )}
                  <span className="w-[88px] text-right text-[13px] font-bold tabular-nums text-ink">{fmtMoney(r.commission, base)}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('crm.commission.payments')} subtitle={t('crm.commission.paymentsHint')} />
          {rows.list.length === 0 ? (
            <div className="mt-3">
              <Empty icon={Banknote} title={t('crm.commission.empty')} text="" />
            </div>
          ) : (
            <div className="mt-3 space-y-1">
              {rows.list.map((c) => (
                <button key={c.id} type="button" onClick={() => c.deal && onNavigate('deals', { deal: c.deal })} className={cx('flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[12.5px]', c.deal && 'hover:bg-white')}>
                  <span className="min-w-0 flex-1">
                    <b className="text-ink">{c.company}</b>
                    <span className="block text-[11px] text-ink-4">
                      {fmtDay(c.date)} · {c.invoiceNumber} · {personById(c.owner)?.name || c.owner}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block tabular-nums text-ink-3">{fmtMoney(c.netBase, base)}</span>
                    <span className="block font-bold tabular-nums text-[#1f7d52]">+{fmtMoney(c.commission, base)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>
      </Reveal>
    </div>
  );
}
