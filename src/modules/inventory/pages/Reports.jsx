// Inventory analytics: stock value, ABC classes, days of cover, slow stock, reorder suggestions and flows.
import { Boxes, Hourglass, PackageX, RefreshCw, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RankList } from '../../../ui/reportKit';
import { Btn, Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import '../messages.more';
import { inventoryReport } from '../report';
import { useInv } from '../store';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;
const CLASS_TONE = { A: 'green', B: 'amber', C: 'grey' };

export default function Reports({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const items = useInv((s) => s.items);
  const moves = useInv((s) => s.moves);
  const warehouses = useInv((s) => s.warehouses);
  const r = useMemo(() => inventoryReport({ items, moves, warehouses, today: TODAY_ISO }), [items, moves, warehouses]);
  const canExport = access.can('inventory', 'reports', 'export');
  const money = (v) => fmtMoney(v, md.business.currency);
  const rank = (groups) => groups.map((g) => ({ key: String(g.key), label: g.key, value: g.value, right: money(g.value) }));
  const canBuy = access.can('procurement', 'requests', 'create');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('inventory.reports.eyebrow')} title={t('inventory.reports.title')} subtitle={t('inventory.reports.subtitle')} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Wallet} label={t('inventory.reports.kValue')} value={money(r.total)} />
        <Kpi icon={Boxes} label={t('inventory.reports.kItems')} value={r.itemCount} unit={t('inventory.reports.itemsOut', { n: r.out })} />
        <Kpi icon={RefreshCw} label={t('inventory.reports.kTurnover')} value={r.turnover === null ? '—' : r.turnover} unit={t('inventory.reports.perYear')} />
        <Kpi icon={Hourglass} label={t('inventory.reports.kSlow')} value={r.slow.length} unit={money(r.slowValue)} />
        <Kpi icon={PackageX} label={t('inventory.reports.kReorder')} value={r.reorder.length} unit={t('inventory.reports.lowHint')} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('inventory.reports.byCategory')} />
          <div className="mt-3"><RankList items={rank(r.byCategory)} empty={t('rk.noData')} /></div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('inventory.reports.byWarehouse')} />
          <div className="mt-3"><RankList items={r.byWarehouse.map((g) => ({ key: g.key, label: `${g.key} · ${t('inventory.reports.skus', { count: g.count })}`, value: g.value, right: money(g.value) }))} empty={t('rk.noData')} /></div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('inventory.reports.flow')} subtitle={t('inventory.reports.flowHint')} />
          <div className="mt-3"><ColumnChart labels={r.months.map(monthLabel)} values={r.issuesByMonth} fmt={money} color="#b8572a" /></div>
          <p className="mt-2 text-[12px] text-ink-3">{t('inventory.reports.issues')}</p>
          <div className="mt-3"><ColumnChart labels={r.months.map(monthLabel)} values={r.receiptsByMonth} fmt={money} /></div>
          <p className="mt-2 text-[12px] text-ink-3">{t('inventory.reports.receipts')}</p>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('inventory.reports.abc')} subtitle={t('inventory.reports.abcHint')} />
          <div className="mt-3 flex flex-wrap gap-2">
            {['A', 'B', 'C'].map((c) => <Pill key={c} tone={CLASS_TONE[c]}>{t('inventory.reports.class')} {c}: {r.abc[c]}</Pill>)}
          </div>
          <p className="mt-3 text-[12.5px] text-ink-3">{t('inventory.reports.abcSummary', { share: r.abc.valueShareA })}</p>
          <p className="mb-1 mt-4 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('inventory.reports.topIssued')} · {t('inventory.reports.topIssuedHint')}</p>
          <RankList items={r.topIssued.slice(0, 5).map((g) => ({ key: String(g.key), label: g.key, value: g.value, right: String(g.value) }))} empty={t('rk.noData')} />
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('inventory.reports.reorder')} subtitle={t('inventory.reports.reorderHint')} right={canExport && <ExportBtn filename="reorder-suggestions.csv" rows={r.reorder} columns={[{ label: t('inventory.voucher.code'), get: (x) => x.code }, { label: t('inventory.voucher.item'), get: (x) => x.name }, { label: t('inventory.reports.onHand'), get: (x) => x.qty }, { label: t('inventory.reports.reorderLevel'), get: (x) => x.reorder }, { label: t('inventory.reports.suggest'), get: (x) => x.suggest }, { label: t('inventory.voucher.unit'), get: (x) => x.unit }]} />} />
          <div className="mt-2 space-y-1">
            {r.reorder.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('inventory.reports.noReorder')}</p>}
            {r.reorder.map((x) => (
              <div key={x.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="block truncate text-ink">{x.name}</b>
                  <span className="block truncate text-ink-4">{t('inventory.reports.onHand')} {x.qty} · {t('inventory.reports.reorderLevel')} {x.reorder}</span>
                </span>
                <Pill tone={x.qty <= 0 ? 'red' : 'amber'}>{t('inventory.reports.suggest')} {x.suggest} {x.unit}</Pill>
              </div>
            ))}
          </div>
          {canBuy && r.reorder.length > 0 && <Btn className="mt-3" variant="soft" onClick={() => onNavigate('procurement-requests')}>{t('inventory.reports.createRequest')}</Btn>}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('inventory.reports.slowTitle')} subtitle={t('inventory.reports.slowHint')} right={canExport && <ExportBtn filename="slow-stock.csv" rows={r.slow} columns={[{ label: t('inventory.voucher.code'), get: (x) => x.code }, { label: t('inventory.voucher.item'), get: (x) => x.name }, { label: t('inventory.reports.onHand'), get: (x) => x.qty }, { label: t('inventory.reports.value'), get: (x) => x.value }, { label: t('inventory.reports.lastIssue'), get: (x) => x.last || '' }]} />} />
          <div className="mt-2 space-y-1">
            {r.slow.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('inventory.reports.noSlow')}</p>}
            {r.slow.map((x) => (
              <div key={x.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="block truncate text-ink">{x.name}</b>
                  <span className="block truncate text-ink-4">{x.qty} {x.unit} · {x.last ? `${t('inventory.reports.lastIssue')} ${fmtDay(x.last)}` : t('inventory.reports.never')}</span>
                </span>
                <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-ink">{money(x.value)}</span>
              </div>
            ))}
          </div>
        </Card>
      </Reveal>
      <Reveal i={4} className="mt-5">
        <Card className="p-5">
          <CardTitle title={t('inventory.reports.stockLevels')} right={canExport && <ExportBtn filename="stock-levels.csv" rows={r.rows} columns={[{ label: t('inventory.voucher.code'), get: (x) => x.code }, { label: t('inventory.voucher.item'), get: (x) => x.name }, { label: t('inventory.reports.class'), get: (x) => r.abc.classes[x.id] }, { label: t('inventory.reports.onHand'), get: (x) => x.qty }, { label: t('inventory.voucher.unit'), get: (x) => x.unit }, { label: t('inventory.reports.value'), get: (x) => x.value }, { label: t('inventory.reports.cover'), get: (x) => (x.cover === null ? '' : x.cover) }]} />} />
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] text-[12.5px]">
              <tbody className="divide-y divide-black/[.05]">
                {r.rows.map((x) => (
                  <tr key={x.id}>
                    <td className="py-2 pr-2"><b className="block text-ink">{x.name}</b><span className="text-[11.5px] text-ink-4">{x.code}</span></td>
                    <td className="py-2 pr-2"><Pill tone={CLASS_TONE[r.abc.classes[x.id]]}>{r.abc.classes[x.id]}</Pill></td>
                    <td className="py-2 pr-2 text-right tabular-nums">{x.qty} {x.unit}</td>
                    <td className="py-2 pr-2 text-right tabular-nums text-ink-3">{x.cover === null ? '—' : t('inventory.reports.coverDays', { n: x.cover })}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{money(x.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
