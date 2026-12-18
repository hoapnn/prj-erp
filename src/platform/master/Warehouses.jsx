// Warehouses and stock on the server: balances with average cost, stock documents (receipt, issue, transfer,
// adjustment, reversal) and the warehouse list. Documents are append-only; a mistake is fixed with a reversal.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData } from '../store';
import Drawer from '../../ui/Drawer';
import { Btn, Card, Empty, Field, Modal, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, Row, useAct, useLoad, useMasterApi } from './kit';
import './messages';

const KINDS = ['receipt', 'issue', 'transfer', 'adjust'];
const KIND_TONE = { receipt: 'green', issue: 'amber', transfer: 'blue', adjust: 'grey', reversal: 'red', revalue: 'grey' };

export default function Warehouses() {
  const api = useMasterApi();
  return api ? <WarehousesPage api={api} /> : <NeedsServer />;
}

function WarehousesPage({ api }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('balances');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('master.eyebrow')} title={t('master.stock.title')} subtitle={t('master.stock.subtitle')} />
      <Reveal className="mt-5">
        <Segmented value={tab} onChange={setTab} options={['balances', 'moves', 'warehouses', 'periods'].map((k) => ({ value: k, label: t(`master.stock.tab.${k}`) }))} />
      </Reveal>
      {tab === 'balances' && <Balances api={api} />}
      {tab === 'moves' && <Moves api={api} />}
      {tab === 'warehouses' && <WarehouseList api={api} />}
      {tab === 'periods' && <Periods api={api} />}
    </div>
  );
}

function useMoney() {
  const md = useMasterData();
  return (n) => fmtMoney(Number(n), md.business.currency);
}

function Balances({ api }) {
  const { t } = useI18n();
  const money = useMoney();
  const whs = useLoad(() => api.get('/warehouses'), [api]);
  const [wh, setWh] = useState('');
  const bal = useLoad(() => api.get(`/stock/balances${wh ? `?warehouseId=${wh}` : ''}`), [api, wh]);
  const rows = bal.data || [];
  const total = rows.reduce((s, r) => s + Number(r.value), 0);
  return (
    <>
      <Reveal i={1} className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <select value={wh} onChange={(e) => setWh(e.target.value)} aria-label={t('master.stock.warehouse')} className={`${inputCls} max-w-[280px]`}>
          <option value="">{t('master.stock.allWarehouses')}</option>
          {(whs.data || []).map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
        </select>
        <p className="text-[13px] text-ink-3">{t('master.stock.totalValue')}: <b className="text-ink">{money(total)}</b></p>
      </Reveal>
      <LoadError error={bal.error} onRetry={bal.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!bal.loading && !bal.error && rows.length === 0 && <Empty title={t('master.stock.noStock')} text={t('master.stock.noStockText')} />}
        {rows.map((r) => (
          <Card key={`${r.warehouse_id}-${r.product_id}`} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[200px] flex-1">
              <p className="text-[13px] font-bold text-ink">{r.product_name}</p>
              <p className="text-[11.5px] text-ink-4">{r.product_code} · {r.warehouse_code}</p>
            </div>
            <p className="text-right text-[12.5px] tabular-nums"><b className="text-ink">{Number(r.qty)}</b> <span className="text-ink-4">{r.unit}</span></p>
            <p className="w-[110px] text-right text-[12px] tabular-nums text-ink-3">{t('master.stock.avg')} {money(r.avg_cost)}</p>
            <p className="w-[120px] text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(r.value)}</p>
          </Card>
        ))}
      </Reveal>
    </>
  );
}

function Moves({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useMoney();
  const [kind, setKind] = useState('');
  const list = useLoad(() => api.get(`/stock/moves?limit=100${kind ? `&kind=${kind}` : ''}`), [api, kind]);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(false);
  const rows = list.data || [];
  return (
    <>
      <Reveal i={1} className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={kind} onChange={setKind} options={[{ value: '', label: t('master.all') }, ...[...KINDS, 'reversal', 'revalue'].map((k) => ({ value: k, label: t(`master.stock.kind.${k}`) }))]} />
        <Btn icon={Plus} onClick={() => setForm(true)}>{t('master.stock.newMove')}</Btn>
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('master.stock.noMoves')} text="" />}
        {rows.map((m) => (
          <button key={m.id} type="button" onClick={() => setOpenId(m.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[180px] flex-1">
                <p className="text-[13px] font-bold text-ink">{m.number}</p>
                <p className="text-[11.5px] text-ink-4">{m.move_date} · {t('master.stock.lineCount', { count: m.line_count })}{m.reason ? ` · ${m.reason}` : ''}</p>
              </div>
              <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(m.total_value)}</p>
              <Pill tone={KIND_TONE[m.kind]}>{t(`master.stock.kind.${m.kind}`)}</Pill>
            </Card>
          </button>
        ))}
      </Reveal>
      <MoveDrawer api={api} id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} money={money} />
      <MoveForm api={api} open={form} onClose={() => setForm(false)} onSaved={(m) => (list.reload(), setOpenId(m.id))} />
    </>
  );
}

function MoveDrawer({ api, id, onClose, onChanged, money }) {
  const { t } = useI18n();
  const act = useAct();
  const d = useLoad(() => (id ? api.get(`/stock/moves/${id}`) : null), [api, id]);
  const m = id ? d.data : null;
  const [rev, setRev] = useState(false);
  return (
    <Drawer open={!!id} onClose={onClose} width={540} label={m?.number}>
      {m && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{m.move_date}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{m.number}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={KIND_TONE[m.kind]}>{t(`master.stock.kind.${m.kind}`)}</Pill>
            {m.reversedBy && <Pill tone="red">{t('master.stock.reversedBy', { number: m.reversedBy.number })}</Pill>}
            {m.ref_type === 'delivery' && <Pill tone="blue">{t('master.stock.fromDelivery')}</Pill>}
          </div>
          {m.reason && <p className="mt-3 text-[13px] text-ink-2">{m.reason}</p>}
          <section className="mt-5">
            {m.lines.map((l) => (
              <Row key={l.line_no} label={`${l.product_code} · ${l.product_name}`}>
                {Number(l.qty)} {l.unit} · {money(l.value)}
              </Row>
            ))}
          </section>
          {m.kind !== 'reversal' && !m.reversedBy && (
            <div className="mt-5"><Btn variant="soft" onClick={() => setRev(true)}>{t('master.stock.reverse')}</Btn></div>
          )}
        </div>
      )}
      <FormModal
        open={rev}
        onClose={() => setRev(false)}
        title={t('master.stock.reverse')}
        subtitle={t('master.stock.reverseHint')}
        fields={[{ key: 'reason', label: t('master.stock.reason'), type: 'textarea', required: true }]}
        onSubmit={(v) => act(() => api.post(`/stock/moves/${m.id}/reverse`, { reason: v.reason }, crypto.randomUUID()).then(() => (d.reload(), onChanged(), true)), t('master.saved'))}
      />
    </Drawer>
  );
}

/** New stock document: kind, warehouse(s), lines of product + quantity (+ unit cost for receipts and increases) */
function MoveForm({ api, open, onClose, onSaved }) {
  const { t } = useI18n();
  const act = useAct();
  const whs = useLoad(() => (open ? api.get('/warehouses') : []), [api, open]);
  const products = useLoad(() => (open ? api.get('/products?limit=500&kind=goods&active=true') : []), [api, open]);
  const [kind, setKind] = useState('receipt');
  const [wh, setWh] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [lines, setLines] = useState([{ productId: '', qty: '', unitCost: '' }]);
  const [busy, setBusy] = useState(false);
  const ws = (whs.data || []).filter((w) => w.active);
  const warehouse = wh || ws.find((w) => w.is_default)?.id || ws[0]?.id || '';
  const set = (i, k, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const needCost = kind === 'receipt';
  const valid = warehouse && lines.length && lines.every((l) => l.productId && Number(l.qty) && (!needCost || l.unitCost !== '')) && (kind !== 'transfer' || (to && to !== warehouse)) && (kind !== 'adjust' || reason.trim().length >= 3);
  const submit = async () => {
    setBusy(true);
    const r = await act(
      () =>
        api.post('/stock/moves', {
          kind,
          warehouseId: warehouse,
          ...(kind === 'transfer' ? { toWarehouseId: to } : {}),
          ...(date ? { date } : {}),
          reason,
          lines: lines.map((l) => ({ productId: l.productId, qty: Number(l.qty), ...(l.unitCost !== '' ? { unitCost: Number(l.unitCost) } : {}) })),
        }, crypto.randomUUID()),
      t('master.saved'),
    );
    setBusy(false);
    if (r && r !== true) {
      onSaved(r);
      setLines([{ productId: '', qty: '', unitCost: '' }]);
      setReason('');
      onClose();
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('master.stock.newMove')}
      width={620}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>{t('master.cancel')}</Btn>
          <Btn onClick={submit} disabled={!valid || busy}>{t('master.save')}</Btn>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label={t('master.stock.kindLabel')}>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
            {KINDS.map((k) => <option key={k} value={k}>{t(`master.stock.kind.${k}`)}</option>)}
          </select>
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label={kind === 'transfer' ? t('master.stock.from') : t('master.stock.warehouse')}>
            <select value={warehouse} onChange={(e) => setWh(e.target.value)} className={inputCls}>
              {ws.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
            </select>
          </Field>
          {kind === 'transfer' && (
            <Field label={t('master.stock.to')}>
              <select value={to} onChange={(e) => setTo(e.target.value)} className={inputCls}>
                <option value="">—</option>
                {ws.filter((w) => w.id !== warehouse).map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
              </select>
            </Field>
          )}
          <Field label={t('master.stock.date')}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
        </div>
        <Field label={t('master.stock.reason') + (kind === 'adjust' ? ' *' : '')} hint={kind === 'adjust' ? t('master.stock.adjustHint') : undefined}>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
        </Field>
        <div className="space-y-2">
          <p className="text-[12px] font-semibold text-ink-2">{t('master.stock.lines')}</p>
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_88px_28px] items-center gap-2 sm:grid-cols-[1fr_96px_120px_28px]">
              <select value={l.productId} onChange={(e) => set(i, 'productId', e.target.value)} aria-label={t('master.products.product')} className={`${inputCls} col-span-3 sm:col-span-1`}>
                <option value="">{t('master.products.product')}</option>
                {(products.data || []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
              </select>
              <input type="number" inputMode="decimal" step="any" value={l.qty} onChange={(e) => set(i, 'qty', e.target.value)} placeholder={t('master.stock.qty')} aria-label={t('master.stock.qty')} className={inputCls} />
              {kind === 'receipt' || kind === 'adjust' ? (
                <input type="number" inputMode="decimal" step="any" value={l.unitCost} onChange={(e) => set(i, 'unitCost', e.target.value)} placeholder={t('master.stock.unitCost')} aria-label={t('master.stock.unitCost')} className={inputCls} />
              ) : <span className="hidden sm:block" />}
              <button type="button" aria-label={t('master.remove')} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="grid h-8 w-7 place-items-center text-ink-4 hover:text-ink disabled:opacity-30"><Trash2 size={15} /></button>
            </div>
          ))}
          <Btn variant="soft" icon={Plus} onClick={() => setLines((ls) => [...ls, { productId: '', qty: '', unitCost: '' }])}>{t('master.stock.addLine')}</Btn>
        </div>
        {kind === 'adjust' && <p className="text-[12px] text-ink-4">{t('master.stock.adjustSign')}</p>}
      </div>
    </Modal>
  );
}

function WarehouseList({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const list = useLoad(() => api.get('/warehouses'), [api]);
  const [form, setForm] = useState(null);
  const [stopping, setStopping] = useState(null);
  const rows = list.data || [];
  const save = (v) =>
    act(async () => {
      if (form.w) await api.patch(`/warehouses/${form.w.id}`, { version: form.w.version, name: v.name, address: v.address, isDefault: v.isDefault });
      else await api.post('/warehouses', { code: v.code, name: v.name, address: v.address, isDefault: !!v.isDefault }, crypto.randomUUID());
      list.reload();
      return true;
    }, t('master.saved'));
  return (
    <>
      <Reveal i={1} className="mt-4 flex justify-end"><Btn icon={Plus} onClick={() => setForm({})}>{t('master.stock.newWarehouse')}</Btn></Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && rows.length === 0 && <Empty title={t('master.stock.noWarehouse')} text={t('master.stock.noWarehouseText')} />}
        {rows.map((w) => (
          <Card key={w.id} className={`flex flex-wrap items-center justify-between gap-3 p-3.5 ${w.active ? '' : 'opacity-60'}`}>
            <div className="min-w-[200px] flex-1">
              <p className="text-[13px] font-bold text-ink">{w.name}</p>
              <p className="text-[11.5px] text-ink-4">{w.code}{w.address ? ` · ${w.address}` : ''}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {w.is_default && <Pill tone="green">{t('master.stock.default')}</Pill>}
              {!w.active && <Pill tone="red">{t('master.stopped')}</Pill>}
              <Btn variant="soft" onClick={() => setForm({ w })}>{t('master.edit')}</Btn>
              <Btn variant="soft" onClick={() => (w.active ? setStopping(w) : act(() => api.patch(`/warehouses/${w.id}`, { version: w.version, active: true }).then(list.reload), t('master.saved')))}>{w.active ? t('master.stop') : t('master.resume')}</Btn>
            </div>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.w ? t('master.edit') : t('master.stock.newWarehouse')}
        initial={form?.w ? { code: form.w.code, name: form.w.name, address: form.w.address, isDefault: form.w.is_default } : {}}
        fields={[
          { key: 'code', label: t('master.code'), required: true, disabled: !!form?.w },
          { key: 'name', label: t('master.name'), required: true },
          { key: 'address', label: t('master.stock.address') },
          { key: 'isDefault', label: t('master.stock.default'), type: 'bool' },
        ]}
        onSubmit={save}
      />
      <FormModal
        open={!!stopping}
        onClose={() => setStopping(null)}
        title={t('master.stock.stopWarehouse')}
        subtitle={t('master.stock.stopHint')}
        fields={[{ key: 'reason', label: t('master.partners.stopReason'), type: 'textarea', required: true }]}
        onSubmit={(v) => act(() => api.patch(`/warehouses/${stopping.id}`, { version: stopping.version, active: false, stoppedReason: v.reason }).then(() => (list.reload(), true)), t('master.saved'))}
      />
    </>
  );
}

function Periods({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useMoney();
  const list = useLoad(() => api.get('/stock/period-close'), [api]);
  const [form, setForm] = useState(false);
  const rows = list.data || [];
  return (
    <>
      <Reveal i={1} className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[560px] text-[12.5px] text-ink-3">{t('master.stock.period.hint')}</p>
        <Btn icon={Plus} onClick={() => setForm(true)}>{t('master.stock.period.close')}</Btn>
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('master.stock.period.none')} text="" />}
        {rows.map((r) => (
          <Card key={r.period} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[160px] flex-1">
              <p className="text-[13px] font-bold text-ink">{r.period}</p>
              <p className="text-[11.5px] text-ink-4">{t('master.stock.period.moves', { count: r.moves })}</p>
            </div>
            <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{t('master.stock.period.delta')}: {money(r.total_delta)}</p>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('master.stock.period.close')}
        subtitle={t('master.stock.period.hint')}
        fields={[{ key: 'period', label: t('master.stock.period.month'), required: true }]}
        onSubmit={(v) => act(() => api.post('/stock/period-close', { period: String(v.period).trim() }, crypto.randomUUID()).then(() => (list.reload(), true)), t('master.stock.period.done'))}
      />
    </>
  );
}
