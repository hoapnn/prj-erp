// Production orders: list, and one order's materials, operations and status flow.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO, addDays, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useUi } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, useCreateFlag } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, inputCls } from '../../../ui/ui';
import { explodeBom, shortages } from '../logic';
import { MO_STATUS, useProd, useProdActions } from '../store';

function OrderModal({ id, onClose }) {
  const { t } = useI18n();
  const access = useAccess();
  const { toast } = useUi();
  const act = useProdActions();
  const o = useProd((s) => s.orders.find((x) => x.id === id));
  const items = useProd((s) => s.items);
  const boms = useProd((s) => s.boms);
  const wcs = useProd((s) => s.workCenters);
  const [good, setGood] = useState('');
  const [scrap, setScrap] = useState('0');
  if (!o) return null;
  const nm = (i) => items.find((x) => x.id === i);
  const need = explodeBom(boms, o.item, o.qty, { deep: false });
  const short = shortages(boms, items, o.item, o.qty);
  const can = access.can('production', 'orders', 'release');
  const issuedQty = (item) => o.issued.filter((x) => x.item === item).reduce((s, x) => s + x.qty, 0);
  const allDone = o.ops.length > 0 && o.ops.every((x) => x.status === 'done');
  return (
    <Modal open onClose={onClose} width={760} title={`${o.number} · ${nm(o.item)?.name}`} subtitle={`${o.qty} ${nm(o.item)?.uom} · ${t('production.col.due')} ${fmtShort(o.due)}`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {can && o.status === 'planned' && <Btn onClick={() => act.move(o.id, 'released')}>{t('production.order.release')}</Btn>}
          {can && ['released', 'in_progress'].includes(o.status) && !o.issued.length && <Btn variant="soft" disabled={short.length > 0} onClick={() => { const r = act.issueMaterials(o.id); if (!r.ok) toast(t('production.order.short')); }}>{t('production.order.issue')}</Btn>}
          {can && o.status === 'released' && o.issued.length > 0 && <Btn onClick={() => act.move(o.id, 'in_progress')}>{t('production.order.start')}</Btn>}
          {can && ['planned', 'released', 'in_progress'].includes(o.status) && <Btn variant="ghost" onClick={() => (act.move(o.id, 'cancelled'), onClose())}>{t('production.order.cancel')}</Btn>}
        </div>
      }>
      <div className="grid gap-4">
        <div className="flex items-center gap-2"><Status map={MO_STATUS} value={o.status} />{short.length > 0 && o.status !== 'done' && <span className="text-[12.5px] font-semibold text-[#b4532a]">{t('production.order.shortList', { list: short.map((x) => `${nm(x.item)?.sku} −${x.short}`).join(', ') })}</span>}</div>
        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('production.order.materials')}</p>
          <table className="w-full text-[12.5px]"><tbody>{need.map((l) => (
            <tr key={l.item} className="border-t border-black/[.05]"><td className="py-1.5">{nm(l.item)?.sku} · {nm(l.item)?.name}</td><td className="py-1.5 text-right tabular-nums">{t('production.order.need')} {l.qty}</td><td className="py-1.5 text-right tabular-nums">{t('production.order.issued')} {issuedQty(l.item)}</td><td className="py-1.5 text-right tabular-nums text-ink-4">{t('production.col.onHand')} {nm(l.item)?.onHand}</td></tr>
          ))}</tbody></table>
        </div>
        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('production.order.ops')}</p>
          <table className="w-full text-[12.5px]"><tbody>{o.ops.map((x) => (
            <tr key={x.seq} className="border-t border-black/[.05]"><td className="py-1.5">{x.seq} · {x.name}</td><td className="py-1.5 text-ink-3">{wcs.find((w) => w.id === x.wc)?.name}</td><td className="py-1.5 text-right tabular-nums">{x.good}/{o.qty}</td><td className="py-1.5 text-right tabular-nums text-ink-4">{x.actualMin}/{Math.round(x.planMin)} min</td><td className="py-1.5 text-right">{x.status}</td></tr>
          ))}</tbody></table>
        </div>
        {o.status === 'in_progress' && can && (
          <div className="flex flex-wrap items-end gap-2 rounded-xl bg-soft p-3">
            <Field label={t('production.order.good')}><input type="number" min={0} className={`${inputCls} w-28`} value={good} onChange={(e) => setGood(e.target.value)} aria-label={t('production.order.good')} /></Field>
            <Field label={t('production.order.scrap')}><input type="number" min={0} className={`${inputCls} w-24`} value={scrap} onChange={(e) => setScrap(e.target.value)} aria-label={t('production.order.scrap')} /></Field>
            <Btn disabled={good === '' || Number(good) < 0 || !allDone} onClick={() => (act.complete(o.id, good, scrap), onClose())}>{t('production.order.complete')}</Btn>
            {!allDone && <span className="text-[12px] text-ink-4">{t('production.order.opsFirst')}</span>}
          </div>
        )}
        {o.status === 'done' && <p className="text-[12.5px] text-ink-3">{t('production.order.result', { good: o.good, scrap: o.scrap })}</p>}
      </div>
    </Modal>
  );
}

export default function Orders({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProdActions();
  const orders = useProd((s) => s.orders);
  const items = useProd((s) => s.items);
  const [sel, setSel] = useState(params?.order || null);
  const [create, setCreate] = useCreateFlag(params);
  const nm = (i) => items.find((x) => x.id === i);
  return (
    <Screen>
      <PageHeader eyebrow={t('production.name')} title={t('production.orders.title')} subtitle={t('production.orders.subtitle', { count: orders.length })} actions={access.can('production', 'orders', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('production.orders.new')}</Btn>} />
      <div className="mt-5">
        <DataTable
          exportName="production-orders.csv"
          search={(o) => `${o.number} ${nm(o.item)?.name} ${nm(o.item)?.sku}`}
          rows={orders}
          onRow={(o) => setSel(o.id)}
          columns={[
            { key: 'number', label: t('production.col.number') },
            { key: 'item', label: t('production.col.item'), get: (o) => nm(o.item)?.name },
            { key: 'qty', label: t('production.col.qty'), right: true },
            { key: 'start', label: t('production.plan.start'), render: (o) => fmtShort(o.start) },
            { key: 'due', label: t('production.col.due'), render: (o) => <span className={o.due < TODAY_ISO && !['done', 'cancelled'].includes(o.status) ? 'font-semibold text-[#b4532a]' : ''}>{fmtShort(o.due)}</span> },
            { key: 'status', label: t('production.col.status'), get: (o) => t(MO_STATUS[o.status][0]), render: (o) => <Status map={MO_STATUS} value={o.status} /> },
          ]}
        />
      </div>
      <RecordModal open={create} onClose={() => setCreate(false)} title={t('production.orders.new')} value={{ item: items.find((i) => i.kind !== 'rm')?.id, qty: 10, due: addDays(TODAY_ISO, 7), start: TODAY_ISO }} onSave={(f) => setSel(act.saveOrder(f).id)} fields={[{ key: 'item', label: t('production.col.item'), type: 'select', required: true, span: 2, options: items.filter((i) => i.kind !== 'rm').map((i) => ({ value: i.id, label: `${i.sku} · ${i.name}` })) }, { key: 'qty', label: t('production.col.qty'), type: 'number', required: true, min: 1 }, { key: 'start', label: t('production.plan.start'), type: 'date' }, { key: 'due', label: t('production.col.due'), type: 'date', required: true }]} />
      {sel && <OrderModal id={sel} onClose={() => setSel(null)} />}
    </Screen>
  );
}
