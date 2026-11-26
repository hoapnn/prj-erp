// Reports, each with CSV: the register by category (cost, accumulated, book value), holdings by department,
// subscription spend by service and category, disposals with gain or loss, and the depreciation forecast for the
// next 12 months.
import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useStore as usePlatform } from '../../../platform/store';
import { Btn, Card, PageHeader, Reveal, Segmented, cx } from '../../../ui/ui';
import { downloadCsv, tableWrap, td, th, useDirectory, useMoney } from '../components/parts';
import { CURRENT_PERIOD, accumulatedAt, addMonths, isLive, monthlyCost, nbvAt, periodLines, round, yearlyCost } from '../logic';
import { HELD, sellingWith, useAssets, useAssetsStore, useSubs } from '../store';

const REPORTS = ['register', 'departments', 'subscriptions', 'disposals', 'forecast'];

export default function Reports() {
  const { t } = useI18n();
  const access = useAccess();
  const { state } = usePlatform();
  const money = useMoney();
  const dir = useDirectory();
  const assets = useAssets();
  const subs = useSubs();
  const store = useAssetsStore((s) => s);
  const [rep, setRep] = useState('register');
  const posted = store.settings.postedThrough || addMonths(CURRENT_PERIOD, -1);
  const r = useMemo(() => {
    const cur = money.cur;
    const live = assets.filter((a) => a.status !== 'disposed');
    const sum = (l, f) => round(l.reduce((n, x) => n + f(x), 0), cur);
    if (rep === 'register') {
      const rows = store.categories.filter((c) => c.kind !== 'subscription').map((c) => {
        const l = live.filter((a) => a.category === c.id);
        return [c.code, c.name, t(`assets.kind.${c.kind}`), c.account, l.length, sum(l, (a) => a.cost), sum(l, (a) => accumulatedAt(a, posted, cur)), sum(l, (a) => nbvAt(a, posted, cur))];
      }).filter((x) => x[4]);
      return { head: ['code', 'category', 'kind', 'account', 'count', 'cost', 'accumulated', 'nbv'], money: [5, 6, 7], rows, total: ['', t('assets.close.total'), '', '', sum(rows, (x) => x[4]), sum(rows, (x) => x[5]), sum(rows, (x) => x[6]), sum(rows, (x) => x[7])] };
    }
    if (rep === 'departments') {
      const ids = [...new Set([...live.map((a) => a.dept), ...subs.filter(isLive).map((s) => s.dept)].filter(Boolean))];
      const rows = ids.map((d) => {
        const l = live.filter((a) => a.dept === d);
        return [dir.dept(d)?.name || d, l.length, l.filter(HELD).length, sum(l, (a) => nbvAt(a, posted, cur)), sum(subs.filter((s) => isLive(s) && s.dept === d), (s) => monthlyCost(s, cur))];
      }).sort((a, b) => b[3] - a[3]);
      return { head: ['department', 'count', 'held', 'nbv', 'subsMonth'], money: [3, 4], rows, total: [t('assets.close.total'), sum(rows, (x) => x[1]), sum(rows, (x) => x[2]), sum(rows, (x) => x[3]), sum(rows, (x) => x[4])] };
    }
    if (rep === 'subscriptions') {
      const rows = subs.filter(isLive).map((s) => [s.code, s.name, s.vendorName, t(`assets.cycle.${s.cycle}`), s.seats ? `${(s.assigned || []).length}/${s.seats}` : (s.assigned || []).length, monthlyCost(s, cur), yearlyCost(s, cur), s.renewal]).sort((a, b) => b[6] - a[6]);
      return { head: ['code', 'service', 'vendor', 'cycle', 'seats', 'month', 'year', 'renewal'], money: [5, 6], rows, total: ['', t('assets.close.total'), '', '', '', sum(rows, (x) => x[5]), sum(rows, (x) => x[6]), ''] };
    }
    if (rep === 'disposals') {
      const rows = assets.filter((a) => a.disposal && a.disposal.status === 'posted').map((a) => [a.disposal.number, a.disposal.date, a.code, a.name, t(`assets.method.${a.disposal.method}`), a.cost, a.disposal.nbv || 0, a.disposal.proceeds || 0, a.disposal.gain || 0]);
      return { head: ['number', 'date', 'code', 'asset', 'method', 'cost', 'nbv', 'proceeds', 'gain'], money: [5, 6, 7, 8], rows, total: ['', '', '', t('assets.close.total'), '', sum(rows, (x) => x[5]), sum(rows, (x) => x[6]), sum(rows, (x) => x[7]), sum(rows, (x) => x[8])] };
    }
    const selling = sellingWith(store.settings, state.erp.departments);
    const start = addMonths(posted, 1);
    const rows = Array.from({ length: 12 }, (_, i) => {
      const p = addMonths(start, i);
      const x = periodLines({ assets: store.assets, subs: store.subs, categories: store.categories, period: p, cur, selling });
      const k = (kind) => sum(x.lines.filter((l) => l.kind === kind), (l) => l.amount);
      return [p, k('fixed'), k('tool'), k('subscription'), x.total];
    });
    return { head: ['period', 'fixed', 'tool', 'subscription', 'total'], money: [1, 2, 3, 4], rows, total: [t('assets.close.total'), sum(rows, (x) => x[1]), sum(rows, (x) => x[2]), sum(rows, (x) => x[3]), sum(rows, (x) => x[4])] };
  }, [rep, assets, subs, store, posted, money.cur, dir, state.erp.departments, t]);
  const csv = () => downloadCsv(`assets-${rep}.csv`, [r.head.map((h) => t(`assets.rep.col.${h}`)), ...r.rows, r.total]);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('assets.name')} title={t('assets.rep.title')} subtitle={t('assets.rep.subtitle', { period: posted })} actions={access.can('assets', 'reports', 'export') && <Btn variant="soft" icon={Download} onClick={csv}>{t('assets.export')}</Btn>} />
      <Reveal i={1} className="mt-5 max-w-full overflow-x-auto"><Segmented size="sm" value={rep} onChange={setRep} className="w-max bg-[#f1f3f2]" options={REPORTS.map((x) => ({ value: x, label: t(`assets.rep.${x}`) }))} /></Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="p-0">
          <div className={tableWrap}>
            <table className="w-full min-w-[640px] text-left text-[12.5px]" data-table={rep}>
              <thead><tr>{r.head.map((h, i) => <th key={h} className={cx(th, r.money.includes(i) && 'text-right')}>{t(`assets.rep.col.${h}`)}</th>)}</tr></thead>
              <tbody>
                {r.rows.length === 0 && <tr><td colSpan={r.head.length} className={cx(td, 'text-ink-4')}>{t('assets.rep.empty')}</td></tr>}
                {r.rows.map((row, j) => (
                  <tr key={j} className="border-t border-black/[.05] bg-white/60">
                    {row.map((v, i) => <td key={i} className={cx(td, r.money.includes(i) && 'text-right tabular-nums', i === 0 && 'font-semibold')}>{r.money.includes(i) ? money.fmt(v) : v}</td>)}
                  </tr>
                ))}
                {r.rows.length > 0 && (
                  <tr className="border-t-2 border-black/[.08] bg-white font-bold">
                    {r.total.map((v, i) => <td key={i} className={cx(td, r.money.includes(i) && 'text-right tabular-nums')}>{r.money.includes(i) ? money.fmt(v) : v}</td>)}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
