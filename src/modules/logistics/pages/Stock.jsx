// Stock by lot and bin: expiry, quarantine, goods receipt with putaway suggestion, and two-way lot traceability.
import { PackagePlus, Search } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO, addDays } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, useCreateFlag } from '../../../ui/modkit';
import { Btn, Modal, PageHeader, Pill } from '../../../ui/ui';
import { abcClasses, putaway, trace } from '../logic';
import { STOCK_STATUS, useLg, useLgActions } from '../store';

export default function Stock({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useLgActions();
  const items = useLg((s) => s.items);
  const stock = useLg((s) => s.stock);
  const locations = useLg((s) => s.locations);
  const moves = useLg((s) => s.moves);
  const [create, setCreate] = useCreateFlag(params);
  const [lot, setLot] = useState(null);
  const draft = { sku: items[0]?.sku, qty: 100, lot: '', expiry: '' };
  const can = access.can('logistics', 'stock', 'edit');
  const abc = abcClasses(items);
  const suggest = (f) => { const item = items.find((i) => i.sku === f.sku); return item ? putaway({ item: { ...item, abc: abc[item.sku] || item.abc }, lot: f.lot, qty: Number(f.qty) || 0, locations, stock }) : []; };
  const tr = lot ? trace(lot, moves) : null;
  const soon = (s) => s.expiry && s.expiry <= addDays(TODAY_ISO, 60);
  return (
    <Screen>
      <PageHeader eyebrow={t('logistics.name')} title={t('logistics.stock.title')} subtitle={t('logistics.stock.subtitle')} actions={access.can('logistics', 'stock', 'create') && <Btn icon={PackagePlus} onClick={() => setCreate(true)}>{t('logistics.stock.receive')}</Btn>} />
      <div className="mt-5">
        <DataTable exportName="stock.csv" search={(s) => `${s.sku} ${s.lot} ${s.loc}`} rows={stock.filter((s) => s.qty > 0)} onRow={(s) => setLot(s.lot)} columns={[
          { key: 'sku', label: 'SKU' }, { key: 'abc', label: 'ABC', get: (s) => abc[s.sku], render: (s) => <Pill tone={abc[s.sku] === 'A' ? 'red' : abc[s.sku] === 'B' ? 'amber' : 'grey'}>{abc[s.sku]}</Pill> },
          { key: 'lot', label: t('logistics.col.lot') }, { key: 'loc', label: t('logistics.col.bin') }, { key: 'qty', label: t('logistics.col.qty'), right: true },
          { key: 'expiry', label: t('logistics.col.expiry'), get: (s) => s.expiry || '', render: (s) => (s.expiry ? <span className={soon(s) ? 'font-semibold text-amber-600' : ''}>{s.expiry}</span> : '—') },
          { key: 'status', label: t('logistics.col.status'), render: (s) => (can ? <select aria-label={t('logistics.col.status')} className="rounded-lg border border-black/10 bg-white px-2 py-1 text-[12px]" value={s.status} onClick={(e) => e.stopPropagation()} onChange={(e) => act.setStatus(s.id, e.target.value)}>{Object.keys(STOCK_STATUS).map((k) => <option key={k} value={k}>{t(`logistics.stock.${k}`)}</option>)}</select> : <Status map={STOCK_STATUS} value={s.status} />) },
        ]} />
      </div>
      <RecordModal open={create} onClose={() => setCreate(false)} title={t('logistics.stock.receive')} value={draft} onSave={(f) => act.receive({ ...f, loc: f.loc || suggest(f)[0]?.loc.id })} extra={(f) => { const sug = suggest(f); return sug.length > 0 && <p className="text-[12.5px] text-ink-3">{t('logistics.stock.suggest', { bin: sug[0].loc.code, free: sug[0].free })}</p>; }}
        fields={[{ key: 'sku', label: 'SKU', type: 'select', required: true, options: items.map((i) => ({ value: i.sku, label: `${i.sku} · ${i.name}` })) }, { key: 'lot', label: t('logistics.col.lot'), required: true }, { key: 'qty', label: t('logistics.col.qty'), type: 'number', required: true }, { key: 'expiry', label: t('logistics.col.expiry'), type: 'date' }, { key: 'loc', label: t('logistics.col.bin'), type: 'select', hint: t('logistics.stock.binHint'), options: [{ value: '', label: '—' }, ...locations.map((l) => ({ value: l.id, label: l.code }))] }]} />
      <Modal open={!!lot} onClose={() => setLot(null)} width={560} title={`${t('logistics.trace.title')} ${lot}`} subtitle={tr ? t('logistics.trace.sum', { i: tr.qtyIn, o: tr.qtyOut }) : ''}>
        {tr && [['backward', tr.backward], ['forward', tr.forward]].map(([k, rows]) => (
          <div key={k} className="mb-3"><p className="mb-1 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4"><Search size={12} />{t(`logistics.trace.${k}`)}</p>
            {rows.length === 0 ? <p className="text-[13px] text-ink-3">—</p> : rows.map((m) => <p key={m.id} className="text-[13px]">{m.at} · {m.ref} · {m.party} · {m.qty}</p>)}
          </div>
        ))}
      </Modal>
    </Screen>
  );
}
