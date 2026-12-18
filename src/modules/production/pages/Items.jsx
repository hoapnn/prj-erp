// Items and bills of material: items with their rolled-up standard cost, BOM versions, and engineering changes (ECN).
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, Tabs, useCreateFlag } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { explodeBom } from '../logic';
import { BOM_STATUS, KIND, useItemRows, useProd, useProdActions } from '../store';

const ECN_STATUS = { draft: ['production.ecnStatus.draft', 'grey'], review: ['production.ecnStatus.review', 'amber'], approved: ['production.ecnStatus.approved', 'green'], rejected: ['production.ecnStatus.rejected', 'red'] };

function BomModal({ open, onClose, bom }) {
  const { t } = useI18n();
  const items = useProd((s) => s.items);
  const boms = useProd((s) => s.boms);
  const act = useProdActions();
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  if (open && !f) {
    const base = bom || { item: items.find((i) => i.kind !== 'rm')?.id, version: 1, status: 'draft', note: '', lines: [] };
    setTimeout(() => setF(JSON.parse(JSON.stringify(base))), 0);
  }
  if (!open && f) setTimeout(() => (setF(null), setErr('')), 0);
  if (!f) return null;
  const line = (i, k, v) => setF((s) => ({ ...s, lines: s.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));
  const save = () => {
    const probe = { ...f, id: f.id || 'new', status: 'active', version: 999, lines: f.lines.filter((l) => l.item).map((l) => ({ ...l, qty: Number(l.qty) || 0, scrap: Number(l.scrap) || 0 })) };
    try {
      explodeBom([...boms.filter((b) => b.id !== f.id), probe], f.item, 1);
    } catch {
      return setErr(t('production.bom.loop'));
    }
    act.saveBom({ ...f, version: Number(f.version) || 1, lines: probe.lines });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={720} title={bom ? t('production.bom.edit') : t('production.bom.new')} footer={<Btn onClick={save} disabled={!f.item || !f.lines.length}>{t('rk.save')}</Btn>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('production.col.item')}>
          <select className={inputCls} value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} aria-label={t('production.col.item')}>
            {items.filter((i) => i.kind !== 'rm').map((i) => <option key={i.id} value={i.id}>{i.sku} · {i.name}</option>)}
          </select>
        </Field>
        <Field label={t('production.bom.version')}><input type="number" min={1} className={inputCls} value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} aria-label={t('production.bom.version')} /></Field>
        <Field label={t('production.col.status')}>
          <select className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label={t('production.col.status')}>
            {Object.keys(BOM_STATUS).map((k) => <option key={k} value={k}>{t(BOM_STATUS[k][0])}</option>)}
          </select>
        </Field>
      </div>
      <div className="mt-4 space-y-2">
        {f.lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_84px_84px_36px] items-center gap-2">
            <select className={inputCls} value={l.item} onChange={(e) => line(i, 'item', e.target.value)} aria-label={t('production.bom.component')}>
              <option value="">—</option>
              {items.filter((x) => x.id !== f.item).map((x) => <option key={x.id} value={x.id}>{x.sku} · {x.name}</option>)}
            </select>
            <input type="number" min={0} step="any" className={inputCls} value={l.qty} onChange={(e) => line(i, 'qty', e.target.value)} aria-label={t('production.bom.qtyPer')} />
            <input type="number" min={0} step="any" className={inputCls} value={l.scrap || 0} onChange={(e) => line(i, 'scrap', e.target.value)} aria-label={t('production.bom.scrap')} />
            <button type="button" onClick={() => setF((s) => ({ ...s, lines: s.lines.filter((_, j) => j !== i) }))} aria-label={t('production.remove')} className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-black/5"><Trash2 size={14} /></button>
          </div>
        ))}
        <p className="grid grid-cols-[1fr_84px_84px_36px] gap-2 px-1 text-[10.5px] font-bold uppercase text-ink-4"><span>{t('production.bom.component')}</span><span>{t('production.bom.qtyPer')}</span><span>{t('production.bom.scrap')}</span><span /></p>
        <Btn variant="soft" icon={Plus} onClick={() => setF((s) => ({ ...s, lines: [...s.lines, { item: '', qty: 1, scrap: 0 }] }))}>{t('production.bom.addLine')}</Btn>
        {err && <p className="text-[12.5px] font-semibold text-[#a94e27]">{err}</p>}
      </div>
    </Modal>
  );
}

export default function Items({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useProdActions();
  const rows = useItemRows();
  const items = useProd((s) => s.items);
  const boms = useProd((s) => s.boms);
  const ecns = useProd((s) => s.ecns);
  const [tab, setTab] = useState('items');
  const [edit, setEdit] = useState(null);
  const [bom, setBom] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const [ecn, setEcn] = useState(null);
  const money = (n) => fmtMoney(n, md.business.currency);
  const can = (r, a) => access.can('production', r, a);
  const nm = (id) => items.find((i) => i.id === id);
  const kinds = Object.entries(KIND).map(([value, k]) => ({ value, label: t(k) }));
  const itemFields = [
    { key: 'sku', label: 'SKU', required: true }, { key: 'name', label: t('production.col.name'), required: true },
    { key: 'kind', label: t('production.col.kind'), type: 'select', options: kinds, required: true }, { key: 'uom', label: t('production.col.uom') },
    { key: 'stdCost', label: t('production.col.stdPrice'), type: 'number', hint: t('production.item.stdHint') }, { key: 'onHand', label: t('production.col.onHand'), type: 'number' },
    { key: 'onOrder', label: t('production.col.onOrder'), type: 'number' }, { key: 'safety', label: t('production.col.safety'), type: 'number' },
    { key: 'lead', label: t('production.col.lead'), type: 'number' }, { key: 'lot', label: t('production.col.lot'), type: 'number' },
  ];
  const dup = (f) => items.some((i) => i.id !== f.id && i.sku.trim().toLowerCase() === (f.sku || '').trim().toLowerCase());
  return (
    <Screen>
      <PageHeader eyebrow={t('production.name')} title={t('production.items.title')} subtitle={t('production.items.subtitle')} actions={<div className="flex gap-2">{tab === 'items' && can('items', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('production.items.new')}</Btn>}{tab === 'boms' && can('boms', 'create') && <Btn icon={Plus} onClick={() => setBom({})}>{t('production.bom.new')}</Btn>}{tab === 'ecn' && can('boms', 'create') && <Btn icon={Plus} onClick={() => setEcn({ status: 'review', item: items.find((i) => i.kind !== 'rm')?.id, requestedBy: access.me.id, date: TODAY_ISO })}>{t('production.ecn.new')}</Btn>}</div>} />
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'items', label: t('production.tab.items') }, { value: 'boms', label: t('production.tab.boms') }, { value: 'ecn', label: t('production.tab.ecn') }]} /></div>
      <div className="mt-4">
        {tab === 'items' && (
          <DataTable
            exportName="production-items.csv"
            search={(r) => `${r.sku} ${r.name}`}
            onRow={can('items', 'edit') ? (r) => setEdit(items.find((i) => i.id === r.id)) : undefined}
            rows={rows}
            columns={[
              { key: 'sku', label: 'SKU' }, { key: 'name', label: t('production.col.name') },
              { key: 'kind', label: t('production.col.kind'), get: (r) => t(KIND[r.kind]) },
              { key: 'onHand', label: t('production.col.onHand'), right: true }, { key: 'safety', label: t('production.col.safety'), right: true },
              { key: 'lead', label: t('production.col.lead'), right: true },
              { key: 'cost', label: t('production.col.stdCost'), right: true, get: (r) => r.cost.total, render: (r) => money(r.cost.total) },
            ]}
          />
        )}
        {tab === 'boms' && (
          <DataTable
            exportName="production-bom.csv"
            onRow={can('boms', 'edit') ? (r) => setBom(r) : undefined}
            rows={[...boms].sort((a, b) => a.item.localeCompare(b.item) || b.version - a.version)}
            columns={[
              { key: 'item', label: t('production.col.item'), get: (b) => `${nm(b.item)?.sku} · ${nm(b.item)?.name}` },
              { key: 'version', label: t('production.bom.version'), right: true },
              { key: 'status', label: t('production.col.status'), render: (b) => <Status map={BOM_STATUS} value={b.status} /> },
              { key: 'lines', label: t('production.bom.components'), get: (b) => b.lines.map((l) => `${nm(l.item)?.sku}×${l.qty}`).join(', ') },
              { key: 'act', label: '', hide: true, render: (b) => (b.status !== 'active' && can('boms', 'approve') ? <Btn variant="soft" onClick={(e) => (e.stopPropagation(), act.activateBom(b.id))}>{t('production.bom.activate')}</Btn> : null) },
            ]}
          />
        )}
        {tab === 'ecn' && (
          <DataTable
            exportName="production-ecn.csv"
            rows={ecns}
            columns={[
              { key: 'number', label: t('production.col.number') }, { key: 'title', label: t('production.ecn.title') },
              { key: 'item', label: t('production.col.item'), get: (e) => nm(e.item)?.sku },
              { key: 'ver', label: t('production.ecn.change'), get: (e) => `v${e.fromVersion} → v${e.toVersion}` },
              { key: 'status', label: t('production.col.status'), render: (e) => <Status map={ECN_STATUS} value={e.status} /> },
              { key: 'act', label: '', hide: true, render: (e) => (e.status === 'review' && can('boms', 'approve') ? <span className="flex gap-1"><Btn variant="soft" onClick={() => act.decideEcn(e.id, 'approved')}>{t('production.ecn.approve')}</Btn><Btn variant="ghost" onClick={() => act.decideEcn(e.id, 'rejected')}>{t('production.ecn.reject')}</Btn></span> : null) },
            ]}
          />
        )}
      </div>
      <RecordModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} title={edit ? t('production.items.edit') : t('production.items.new')} fields={itemFields} value={edit || { kind: 'rm', uom: 'pcs', onHand: 0, onOrder: 0, safety: 0, lead: 0, stdCost: 0 }} onSave={(f) => (dup(f) ? act.saveItem({ ...f, sku: `${f.sku}-2` }) : act.saveItem(f))} />
      <RecordModal open={!!ecn} onClose={() => setEcn(null)} title={t('production.ecn.new')} value={ecn || {}} onSave={(f) => act.saveEcn({ ...f, date: f.date || TODAY_ISO })} fields={[{ key: 'title', label: t('production.ecn.title'), required: true, span: 2 }, { key: 'item', label: t('production.col.item'), type: 'select', required: true, options: items.filter((i) => i.kind !== 'rm').map((i) => ({ value: i.id, label: `${i.sku} · ${i.name}` })) }, { key: 'reason', label: t('production.ecn.reason') }, { key: 'fromVersion', label: t('production.ecn.from'), type: 'number' }, { key: 'toVersion', label: t('production.ecn.to'), type: 'number' }]} />
      <BomModal open={!!bom} onClose={() => setBom(null)} bom={bom?.id ? bom : null} />
      <Pill className="hidden">.</Pill>
    </Screen>
  );
}
