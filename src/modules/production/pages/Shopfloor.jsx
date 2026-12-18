// Shop floor (MES): the operator's view. Pick a running order, report output and time per operation, log downtime.
import { ClipboardCheck, OctagonAlert } from 'lucide-react';
import { useState } from 'react';
import { fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, RecordModal, Screen } from '../../../ui/modkit';
import { Btn, Card, PageHeader, Pill } from '../../../ui/ui';
import { useProd, useProdActions } from '../store';

export default function Shopfloor() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProdActions();
  const orders = useProd((s) => s.orders);
  const items = useProd((s) => s.items);
  const wcs = useProd((s) => s.workCenters);
  const downtime = useProd((s) => s.downtime);
  const [rep, setRep] = useState(null);
  const [dt, setDt] = useState(null);
  const can = access.can('production', 'shopfloor', 'report');
  const active = orders.filter((o) => ['released', 'in_progress'].includes(o.status));
  const wc = (id) => wcs.find((w) => w.id === id);
  const nm = (i) => items.find((x) => x.id === i);
  return (
    <Screen>
      <PageHeader eyebrow={t('production.name')} title={t('production.shop.title')} subtitle={t('production.shop.subtitle')} actions={can && <Btn variant="soft" icon={OctagonAlert} onClick={() => setDt({ wc: wcs[0]?.id, min: 15 })}>{t('production.shop.logDown')}</Btn>} />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {active.length === 0 && <Card className="p-6 text-[13px] text-ink-3">{t('production.shop.none')}</Card>}
        {active.map((o) => (
          <Card key={o.id} className="p-4" data-order={o.number}>
            <div className="flex items-start justify-between gap-2"><div><p className="text-[14px] font-bold text-ink">{o.number} · {nm(o.item)?.name}</p><p className="text-[12px] text-ink-4">{o.qty} {nm(o.item)?.uom} · {t('production.col.due')} {fmtShort(o.due)}</p></div><Pill tone={o.status === 'in_progress' ? 'amber' : 'blue'}>{t(`production.status.${o.status}`)}</Pill></div>
            <div className="mt-3 space-y-2">
              {o.ops.map((x) => (
                <div key={x.seq} className="flex items-center justify-between gap-2 rounded-xl bg-soft px-3 py-2.5">
                  <div className="min-w-0"><p className="truncate text-[13px] font-semibold text-ink">{x.seq} · {x.name}</p><p className="text-[11.5px] text-ink-4">{wc(x.wc)?.name} · {x.good}/{o.qty} · {x.actualMin}/{Math.round(x.planMin)} min</p></div>
                  {can && x.status !== 'done' && o.issued.length > 0 && <Btn variant="soft" icon={ClipboardCheck} onClick={() => setRep({ o, x, wc: x.wc, produced: Math.max(0, o.qty - x.produced), good: Math.max(0, o.qty - x.good), runMin: 0, shiftMin: 0, downMin: 0, reason: '', finish: true })}>{t('production.shop.report')}</Btn>}
                  {x.status === 'done' && <Pill tone="green">{t('production.shop.done')}</Pill>}
                </div>
              ))}
              {!o.issued.length && <p className="text-[12px] text-ink-4">{t('production.shop.needIssue')}</p>}
            </div>
          </Card>
        ))}
      </div>
      <p className="mb-2 mt-7 text-[13px] font-bold text-ink">{t('production.shop.downLog')}</p>
      <DataTable exportName="downtime.csv" rows={downtime} columns={[{ key: 'date', label: t('production.shop.date'), render: (d) => fmtShort(d.date) }, { key: 'wc', label: t('production.routing.wc'), get: (d) => wc(d.wc)?.name }, { key: 'min', label: t('production.shop.minutes'), right: true }, { key: 'reason', label: t('production.shop.reason') }]} />
      <RecordModal open={!!rep} onClose={() => setRep(null)} title={rep ? `${rep.o.number} · ${rep.x.name}` : ''} value={rep || {}} saveLabel={t('production.shop.report')} onSave={(f) => act.reportOp(rep.o.id, rep.x.seq, f)} fields={[{ key: 'produced', label: t('production.shop.produced'), type: 'number', required: true }, { key: 'good', label: t('production.order.good'), type: 'number', required: true }, { key: 'runMin', label: t('production.shop.runMin'), type: 'number', required: true }, { key: 'shiftMin', label: t('production.shop.shiftMin'), type: 'number', hint: t('production.shop.shiftHint') }, { key: 'downMin', label: t('production.shop.minutes'), type: 'number' }, { key: 'reason', label: t('production.shop.reason'), show: (f) => Number(f.downMin) > 0 }, { key: 'finish', label: t('production.shop.finish'), type: 'select', required: true, options: [{ value: true, label: t('production.shop.yes') }, { value: false, label: t('production.shop.no') }] }]} />
      <RecordModal open={!!dt} onClose={() => setDt(null)} title={t('production.shop.logDown')} value={dt || {}} onSave={act.logDowntime} fields={[{ key: 'wc', label: t('production.routing.wc'), type: 'select', required: true, options: wcs.map((w) => ({ value: w.id, label: w.name })) }, { key: 'min', label: t('production.shop.minutes'), type: 'number', required: true }, { key: 'reason', label: t('production.shop.reason'), required: true, span: 2 }]} />
    </Screen>
  );
}
