// Assets dialogs: register or edit an asset, hand over / take back, dispose, maintenance, subscriptions and
// renewals, requests and fulfilment, counts, categories, and registering from Purchasing's vendor bills.
import { useEffect, useMemo, useState } from 'react';
import { TODAY_ISO } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { Btn, Field, Modal, Toggle, cx, inputCls } from '../../../ui/ui';
import { CONDITIONS, CYCLES, DISPOSAL_METHODS, MAINT_TYPES, cycleCost, disposalResult, periodOf, round, seatsFree } from '../logic';
import { AVAILABLE, HELD, useAssetActions, useAssetsStore, useSubs } from '../store';
import { useDirectory, useMoney } from './parts';

const grid = 'grid gap-3 sm:grid-cols-2';
const Err = ({ children }) => (children ? <p className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-[12.5px] font-semibold text-[#c83e3e]" role="alert">{children}</p> : null);
const Hint = ({ children }) => (children ? <p className="mt-3 rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12.5px] text-[#8a5a08]">{children}</p> : null);
const Sel = ({ label, value, onChange, children }) => (
  <Field label={label}>
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={inputCls} aria-label={label}>{children}</select>
  </Field>
);
const In = ({ label, value, onChange, type = 'text', hint, ...p }) => (
  <Field label={label} hint={hint}>
    <input type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={inputCls} aria-label={label} {...p} />
  </Field>
);

export function PeopleSelect({ label, value, onChange, exclude = [] }) {
  const { t } = useI18n();
  const dir = useDirectory();
  return (
    <Sel label={label} value={value} onChange={onChange}>
      <option value="">{t('assets.pick')}</option>
      {dir.people.filter((u) => !exclude.includes(u.id)).map((u) => <option key={u.id} value={u.id}>{u.name} · {u.title}</option>)}
    </Sel>
  );
}

/** Register or edit a fixed asset or a tool */
export function AssetEditor({ open, onClose, asset, preset, onSaved }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useAssetActions();
  const money = useMoney();
  const dir = useDirectory();
  const categories = useAssetsStore((s) => s.categories).filter((c) => c.kind !== 'subscription');
  const settings = useAssetsStore((s) => s.settings);
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    setErr('');
    const a = asset || {};
    setF(asset
      ? { name: a.name, category: a.category, brand: a.brand, model: a.model, serial: a.serial, vendor: a.vendor || '', vendorName: a.vendorName, po: a.po, bill: a.bill, purchaseDate: a.purchaseDate, inServiceDate: a.inServiceDate, cost: a.cost, months: a.plan?.months, residual: a.plan?.residual, location: a.location, dept: a.dept || '', notes: a.notes, warrantyUntil: a.warranty?.until || '', warrantyProvider: a.warranty?.provider || '', warrantyTerms: a.warranty?.terms || '' }
      : { name: '', category: categories[0]?.id || '', qty: 1, inServiceDate: TODAY_ISO, purchaseDate: TODAY_ISO, cost: '', location: settings.locations?.[0] || '', dept: '', condition: 'new', vendor: '', vendorName: '', ...(preset || {}) });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = categories.find((x) => x.id === f.category);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v, ...(k === 'category' && !asset ? { months: categories.find((y) => y.id === v)?.months } : {}) }));
  const locked = asset && act.locked(asset);
  const below = c?.kind === 'fixed' && Number(f.cost) > 0 && Number(f.cost) < (settings.threshold || 0);
  const above = c?.kind === 'tool' && Number(f.cost) >= (settings.threshold || Infinity);
  const save = () => {
    const r = act.saveAsset({ ...f, months: f.months || c?.months }, asset?.id);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onSaved?.(r.asset);
    onClose();
  };
  const suppliers = md.partners.filter((p) => (p.roles || []).includes('supplier'));
  return (
    <Modal open={open} onClose={onClose} width={640} title={asset ? t('assets.editor.edit', { code: asset.code }) : t('assets.editor.title')} subtitle={t('assets.editor.subtitle')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{asset ? t('assets.save') : t('assets.editor.register')}</Btn></>}>
      <div className={grid}>
        <div className="sm:col-span-2"><In label={t('assets.f.name')} value={f.name} onChange={set('name')} /></div>
        <Sel label={t('assets.f.category')} value={f.category} onChange={set('category')}>
          {categories.map((x) => <option key={x.id} value={x.id} disabled={locked && x.kind !== asset.kind}>{x.code} · {x.name} ({t(`assets.kind.${x.kind}`)})</option>)}
        </Sel>
        {!asset && c?.kind === 'tool' ? <In label={t('assets.f.qty')} type="number" min="1" max="50" value={f.qty} onChange={set('qty')} hint={t('assets.f.qtyHint')} /> : <In label={t('assets.f.serial')} value={f.serial} onChange={set('serial')} />}
        {!asset && c?.kind === 'tool' && <In label={t('assets.f.serial')} value={f.serial} onChange={set('serial')} />}
        <In label={t('assets.f.brand')} value={f.brand} onChange={set('brand')} />
        <In label={t('assets.f.model')} value={f.model} onChange={set('model')} />
      </div>
      <h4 className="mb-2 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('assets.editor.purchase')}</h4>
      <div className={grid}>
        <Sel label={t('assets.f.vendor')} value={f.vendor} onChange={set('vendor')}>
          <option value="">{t('assets.f.otherVendor')}</option>
          {suppliers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Sel>
        {!f.vendor ? <In label={t('assets.f.vendorName')} value={f.vendorName} onChange={set('vendorName')} /> : <div className="hidden sm:block" />}
        <In label={t('assets.f.po')} value={f.po} onChange={set('po')} placeholder="PO-2026-0002" />
        <In label={t('assets.f.bill')} value={f.bill} onChange={set('bill')} placeholder="HDM-2026-0001" />
        <In label={t('assets.f.purchaseDate')} type="date" value={f.purchaseDate} onChange={set('purchaseDate')} />
        <In label={t('assets.f.inService')} type="date" value={f.inServiceDate} onChange={set('inServiceDate')} disabled={locked} />
        <In label={t('assets.f.cost', { cur: money.cur })} type="number" min="0" step="0.01" value={f.cost} onChange={set('cost')} disabled={locked} hint={c?.kind === 'tool' && f.qty > 1 ? t('assets.f.costEach') : null} />
        <In label={c?.kind === 'tool' ? t('assets.f.allocMonths') : t('assets.f.lifeMonths')} type="number" min="1" value={f.months ?? c?.months ?? ''} onChange={set('months')} disabled={locked} />
        {c?.kind === 'fixed' && <In label={t('assets.f.residual', { cur: money.cur })} type="number" min="0" value={f.residual} onChange={set('residual')} disabled={locked} />}
      </div>
      {locked && <Hint>{t('assets.editor.locked')}</Hint>}
      {below && <Hint>{t('assets.editor.below', { amount: money.fmt(settings.threshold) })}</Hint>}
      {above && <Hint>{t('assets.editor.above', { amount: money.fmt(settings.threshold) })}</Hint>}
      <h4 className="mb-2 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('assets.editor.place')}</h4>
      <div className={grid}>
        <Sel label={t('assets.f.location')} value={f.location} onChange={set('location')}>
          <option value="">{t('assets.none')}</option>
          {(settings.locations || []).map((l) => <option key={l} value={l}>{l}</option>)}
        </Sel>
        <Sel label={t('assets.f.dept')} value={f.dept} onChange={set('dept')}>
          <option value="">{t('assets.none')}</option>
          {dir.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Sel>
        {!asset && (
          <label className="flex items-center gap-2.5 text-[12.5px] font-semibold text-ink-2 sm:col-span-2">
            <Toggle checked={!!f.inUse} onChange={set('inUse')} label={t('assets.f.inUse')} />
            {t('assets.f.inUse')}
          </label>
        )}
        <In label={t('assets.f.warrantyUntil')} type="date" value={f.warrantyUntil} onChange={set('warrantyUntil')} />
        <In label={t('assets.f.warrantyProvider')} value={f.warrantyProvider} onChange={set('warrantyProvider')} />
        <div className="sm:col-span-2"><In label={t('assets.f.notes')} value={f.notes} onChange={set('notes')} /></div>
      </div>
      <Err>{err}</Err>
    </Modal>
  );
}

/** Hand assets to a person, or move them to another person (transfer) */
export function HandoverModal({ open, onClose, assets: ids = [], user: presetUser, onDone }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const all = useAssetsStore((s) => s.assets);
  const [user, setUser] = useState('');
  const [pick, setPick] = useState([]);
  const [f, setF] = useState({ date: TODAY_ISO, note: '', condition: '' });
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    setUser(presetUser || '');
    setPick(ids);
    setF({ date: TODAY_ISO, note: '', condition: '' });
    setErr('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = all.filter((a) => pick.includes(a.id));
  const from = chosen.find(HELD)?.holder;
  const stock = all.filter((a) => AVAILABLE.includes(a.status) && !pick.includes(a.id));
  const save = () => {
    const r = act.assign(pick, { user, ...f });
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onDone?.(r.handover);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={560} title={from ? t('assets.handover.transferTitle') : t('assets.handover.title')} subtitle={t('assets.handover.subtitle')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save} disabled={!user || !pick.length}>{from ? t('assets.handover.transfer') : t('assets.handover.save')}</Btn></>}>
      <div className="space-y-3">
        <PeopleSelect label={t('assets.handover.to')} value={user} onChange={setUser} exclude={from ? [from] : []} />
        <div>
          <p className="mb-1.5 text-[12px] font-semibold text-ink-2">{t('assets.handover.items')}</p>
          <ul className="space-y-1.5" data-list="handover-items">
            {chosen.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-[12.5px] shadow-chip">
                <span className="min-w-0 truncate"><b>{a.code}</b> {a.name}</span>
                {!ids.includes(a.id) && <button type="button" className="text-[12px] font-semibold text-ink-3 hover:text-ink" onClick={() => setPick((p) => p.filter((x) => x !== a.id))}>{t('assets.remove')}</button>}
              </li>
            ))}
          </ul>
          {!from && stock.length > 0 && (
            <select value="" onChange={(e) => e.target.value && setPick((p) => [...p, e.target.value])} className={cx(inputCls, 'mt-2')} aria-label={t('assets.handover.add')}>
              <option value="">{t('assets.handover.add')}</option>
              {stock.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}{a.serial ? ` · ${a.serial}` : ''}</option>)}
            </select>
          )}
        </div>
        <div className={grid}>
          <In label={t('assets.f.date')} type="date" value={f.date} onChange={(v) => setF((x) => ({ ...x, date: v }))} />
          <Sel label={t('assets.f.condition')} value={f.condition} onChange={(v) => setF((x) => ({ ...x, condition: v }))}>
            <option value="">{t('assets.handover.asIs')}</option>
            {CONDITIONS.map((c) => <option key={c} value={c}>{t(`assets.cond.${c}`)}</option>)}
          </Sel>
        </div>
        <In label={t('assets.f.handoverNote')} value={f.note} onChange={(v) => setF((x) => ({ ...x, note: v }))} placeholder={t('assets.handover.notePh')} />
      </div>
      <Err>{err}</Err>
    </Modal>
  );
}

/** Take assets back from their holder */
export function ReturnModal({ open, onClose, assets: ids = [], onDone }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const all = useAssetsStore((s) => s.assets);
  const locations = useAssetsStore((s) => s.settings.locations || []);
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) (setF({ date: TODAY_ISO, condition: '', note: '', location: locations[0] || '' }), setErr(''));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = all.filter((a) => ids.includes(a.id));
  const save = () => {
    const r = act.takeBack(ids, f);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onDone?.(r.handover);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('assets.ret.title')} subtitle={t('assets.ret.subtitle', { count: list.length })} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{t('assets.ret.save')}</Btn></>}>
      <ul className="mb-3 space-y-1.5">{list.map((a) => <li key={a.id} className="rounded-xl bg-white px-3 py-2 text-[12.5px] shadow-chip"><b>{a.code}</b> {a.name}</li>)}</ul>
      <div className={grid}>
        <In label={t('assets.f.date')} type="date" value={f.date} onChange={(v) => setF((x) => ({ ...x, date: v }))} />
        <Sel label={t('assets.f.conditionBack')} value={f.condition} onChange={(v) => setF((x) => ({ ...x, condition: v }))}>
          <option value="">{t('assets.handover.asIs')}</option>
          {CONDITIONS.map((c) => <option key={c} value={c}>{t(`assets.cond.${c}`)}</option>)}
        </Sel>
        <Sel label={t('assets.f.storeAt')} value={f.location} onChange={(v) => setF((x) => ({ ...x, location: v }))}>
          {locations.map((l) => <option key={l} value={l}>{l}</option>)}
        </Sel>
        <In label={t('assets.f.handoverNote')} value={f.note} onChange={(v) => setF((x) => ({ ...x, note: v }))} />
      </div>
      <Err>{err}</Err>
    </Modal>
  );
}

/** Ask to dispose of an asset: the book value, proceeds and gain or loss are shown before it goes for approval */
export function DisposeModal({ open, onClose, asset }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const money = useMoney();
  const posted = useAssetsStore((s) => s.settings.postedThrough);
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) (setF({ method: 'sale', date: TODAY_ISO, proceeds: '', costs: '', buyer: '', reason: '' }), setErr(''));
  }, [open]);
  if (!asset) return null;
  const res = disposalResult(asset, f, posted || periodOf(TODAY_ISO), money.cur);
  const save = () => {
    const r = act.requestDisposal(asset.id, f);
    if (r.error) return setErr(t(`assets.err.${r.error}`, { period: r.need }));
    onClose();
  };
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Modal open={open} onClose={onClose} width={560} title={t('assets.disp.title', { code: asset.code })} subtitle={t('assets.disp.subtitle')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{t('assets.disp.send')}</Btn></>}>
      <div className={grid}>
        <Sel label={t('assets.f.method')} value={f.method} onChange={set('method')}>{DISPOSAL_METHODS.map((m) => <option key={m} value={m}>{t(`assets.method.${m}`)}</option>)}</Sel>
        <In label={t('assets.f.date')} type="date" value={f.date} onChange={set('date')} />
        {f.method === 'sale' && <In label={t('assets.f.proceeds', { cur: money.cur })} type="number" min="0" value={f.proceeds} onChange={set('proceeds')} />}
        {f.method === 'sale' && <In label={t('assets.f.buyer')} value={f.buyer} onChange={set('buyer')} />}
        <In label={t('assets.f.disposalCosts', { cur: money.cur })} type="number" min="0" value={f.costs} onChange={set('costs')} />
        <div className="sm:col-span-2"><In label={t('assets.f.reason')} value={f.reason} onChange={set('reason')} /></div>
      </div>
      {asset.kind !== 'subscription' && (
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-white p-3 text-[12.5px] shadow-chip sm:grid-cols-4" data-card="disposal-result">
          <span><span className="block text-ink-4">{t('assets.f.costShort')}</span><b>{money.fmt(asset.cost)}</b></span>
          <span><span className="block text-ink-4">{t('assets.disp.acc')}</span><b>{money.fmt(res.accumulated)}</b></span>
          <span><span className="block text-ink-4">{t('assets.disp.nbv')}</span><b>{money.fmt(res.nbv)}</b></span>
          <span><span className="block text-ink-4">{res.gain >= 0 ? t('assets.disp.gain') : t('assets.disp.loss')}</span><b className={res.gain >= 0 ? 'text-[#1d7a4c]' : 'text-[#d24545]'}>{money.fmt(Math.abs(res.gain))}</b></span>
        </div>
      )}
      <Err>{err}</Err>
    </Modal>
  );
}

/** Schedule maintenance, or log a repair that starts now */
export function MaintModal({ open, onClose, asset: presetAsset, maint }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const md = useMasterData();
  const money = useMoney();
  const assets = useAssetsStore((s) => s.assets).filter((a) => a.status !== 'disposed');
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    setErr('');
    setF(maint ? { ...maint, vendor: maint.vendor || '' } : { asset: presetAsset || '', type: 'preventive', date: TODAY_ISO, vendor: '', vendorName: '', cost: '', note: '', start: false });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    const r = act.saveMaint(f, maint?.id);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onClose();
  };
  const suppliers = md.partners.filter((p) => (p.roles || []).includes('supplier'));
  return (
    <Modal open={open} onClose={onClose} width={560} title={maint ? t('assets.maint.edit', { number: maint.number }) : t('assets.maint.title')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{t('assets.save')}</Btn></>}>
      <div className={grid}>
        <div className="sm:col-span-2">
          <Sel label={t('assets.f.asset')} value={f.asset} onChange={set('asset')}>
            <option value="">{t('assets.pick')}</option>
            {assets.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </Sel>
        </div>
        <Sel label={t('assets.f.type')} value={f.type} onChange={set('type')}>{MAINT_TYPES.map((m) => <option key={m} value={m}>{t(`assets.mtype.${m}`)}</option>)}</Sel>
        <In label={t('assets.f.date')} type="date" value={f.date} onChange={set('date')} />
        <Sel label={t('assets.f.vendor')} value={f.vendor} onChange={set('vendor')}>
          <option value="">{t('assets.f.otherVendor')}</option>
          {suppliers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Sel>
        {!f.vendor && <In label={t('assets.f.vendorName')} value={f.vendorName} onChange={set('vendorName')} />}
        <In label={t('assets.f.estCost', { cur: money.cur })} type="number" min="0" value={f.cost} onChange={set('cost')} />
        <div className="sm:col-span-2"><In label={t('assets.f.note')} value={f.note} onChange={set('note')} /></div>
        {!maint && (
          <label className="flex items-center gap-2.5 text-[12.5px] font-semibold text-ink-2 sm:col-span-2">
            <Toggle checked={!!f.start} onChange={set('start')} label={t('assets.maint.startNow')} />
            {t('assets.maint.startNow')}
          </label>
        )}
      </div>
      <Err>{err}</Err>
    </Modal>
  );
}

export function CompleteMaintModal({ open, onClose, maint }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const money = useMoney();
  const [f, setF] = useState({});
  useEffect(() => {
    if (open && maint) setF({ cost: maint.cost || '', note: '', condition: 'good', next: '' });
  }, [open, maint]);
  if (!maint) return null;
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Modal open={open} onClose={onClose} width={500} title={t('assets.maint.complete', { number: maint.number })} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={() => (act.completeMaint(maint.id, f), onClose())}>{t('assets.maint.done')}</Btn></>}>
      <div className={grid}>
        <In label={t('assets.f.finalCost', { cur: money.cur })} type="number" min="0" value={f.cost} onChange={set('cost')} />
        <Sel label={t('assets.f.conditionAfter')} value={f.condition} onChange={set('condition')}>{CONDITIONS.map((c) => <option key={c} value={c}>{t(`assets.cond.${c}`)}</option>)}</Sel>
        <In label={t('assets.f.nextDate')} type="date" value={f.next} onChange={set('next')} hint={t('assets.maint.nextHint')} />
        <In label={t('assets.f.workDone')} value={f.note} onChange={set('note')} />
      </div>
    </Modal>
  );
}

/** Register or edit a subscription */
export function SubEditor({ open, onClose, sub, preset, onSaved }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useAssetActions();
  const money = useMoney();
  const dir = useDirectory();
  const categories = useAssetsStore((s) => s.categories).filter((c) => c.kind === 'subscription');
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    setErr('');
    setF(sub ? { ...sub, vendor: sub.vendor || '', seats: sub.seats || '' } : { name: '', category: categories[0]?.id || '', cycle: 'monthly', billing: 'flat', price: '', seats: '', start: TODAY_ISO, renewal: '', autoRenew: true, notice: 7, owner: '', vendor: '', vendorName: '', plan: '', ...(preset || {}) });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v, ...(k === 'cycle' && !sub ? { notice: v === 'yearly' ? 30 : 7 } : {}) }));
  const renewal = f.renewal || (f.start ? defaultRenewal(f.start, f.cycle) : '');
  const save = () => {
    const r = act.saveSub({ ...f, renewal }, sub?.id);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onSaved?.(r.sub);
    onClose();
  };
  const suppliers = md.partners.filter((p) => (p.roles || []).includes('supplier'));
  const cost = cycleCost({ ...f, price: Number(f.price) || 0, seats: Number(f.seats) || 0 });
  return (
    <Modal open={open} onClose={onClose} width={620} title={sub ? t('assets.subEd.edit', { code: sub.code }) : t('assets.subEd.title')} subtitle={t('assets.subEd.subtitle')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{sub ? t('assets.save') : t('assets.subEd.register')}</Btn></>}>
      <div className={grid}>
        <In label={t('assets.f.service')} value={f.name} onChange={set('name')} placeholder="Google Workspace" />
        <In label={t('assets.f.plan')} value={f.plan} onChange={set('plan')} placeholder="Business Standard" />
        <Sel label={t('assets.f.category')} value={f.category} onChange={set('category')}>{categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Sel>
        <Sel label={t('assets.f.vendor')} value={f.vendor} onChange={set('vendor')}>
          <option value="">{t('assets.f.otherVendor')}</option>
          {suppliers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Sel>
        {!f.vendor && <In label={t('assets.f.vendorName')} value={f.vendorName} onChange={set('vendorName')} />}
        <Sel label={t('assets.f.cycle')} value={f.cycle} onChange={set('cycle')}>{CYCLES.map((c) => <option key={c} value={c}>{t(`assets.cycle.${c}`)}</option>)}</Sel>
        <Sel label={t('assets.f.billing')} value={f.billing} onChange={set('billing')}><option value="flat">{t('assets.billing.flat')}</option><option value="per_seat">{t('assets.billing.per_seat')}</option></Sel>
        <In label={f.billing === 'per_seat' ? t('assets.f.pricePerSeat', { cur: money.cur }) : t('assets.f.pricePerCycle', { cur: money.cur })} type="number" min="0" step="0.01" value={f.price} onChange={set('price')} />
        <In label={t('assets.f.seats')} type="number" min="1" value={f.seats} onChange={set('seats')} hint={f.billing === 'per_seat' ? null : t('assets.f.seatsHint')} />
        {!sub && <In label={t('assets.f.start')} type="date" value={f.start} onChange={set('start')} />}
        <In label={t('assets.f.renewal')} type="date" value={renewal} onChange={set('renewal')} />
        <In label={t('assets.f.notice')} type="number" min="0" value={f.notice} onChange={set('notice')} />
        <PeopleSelect label={t('assets.f.owner')} value={f.owner} onChange={set('owner')} />
        <In label={t('assets.f.po')} value={f.po} onChange={set('po')} />
        <In label={t('assets.f.bill')} value={f.bill} onChange={set('bill')} />
        <In label={t('assets.f.url')} value={f.url} onChange={set('url')} />
        <label className="flex items-center gap-2.5 text-[12.5px] font-semibold text-ink-2 sm:col-span-2">
          <Toggle checked={!!f.autoRenew} onChange={set('autoRenew')} label={t('assets.f.autoRenew')} />
          {t('assets.f.autoRenew')}
        </label>
      </div>
      <p className="mt-3 text-[12.5px] text-ink-3" data-card="cost">{t('assets.subEd.cost', { cycle: money.fmt(cost), month: money.fmt(round(cost / (f.cycle === 'yearly' ? 12 : 1), money.cur)) })}{dir && ''}</p>
      <Err>{err}</Err>
    </Modal>
  );
}
const defaultRenewal = (start, cycle) => {
  const [y, m, d] = start.split('-').map(Number);
  const n = new Date(y, m - 1 + (cycle === 'yearly' ? 12 : 1), d);
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

export function RenewModal({ open, onClose, sub }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const money = useMoney();
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open && sub) (setF({ price: sub.price, seats: sub.seats || '' }), setErr(''));
  }, [open, sub]);
  if (!sub) return null;
  const cost = cycleCost({ ...sub, price: Number(f.price) || 0, seats: Number(f.seats) || sub.seats });
  const save = () => {
    const r = act.renew(sub.id, f);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={460} title={t('assets.renew.title', { name: sub.name })} subtitle={sub.status === 'expired' ? t('assets.renew.fromToday') : t('assets.renew.from', { date: sub.renewal })} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{t('assets.renew.save', { amount: money.fmt(cost) })}</Btn></>}>
      <div className={grid}>
        <In label={sub.billing === 'per_seat' ? t('assets.f.pricePerSeat', { cur: money.cur }) : t('assets.f.pricePerCycle', { cur: money.cur })} type="number" min="0" step="0.01" value={f.price} onChange={(v) => setF((x) => ({ ...x, price: v }))} />
        {sub.billing === 'per_seat' && <In label={t('assets.f.seats')} type="number" min={(sub.assigned || []).length || 1} value={f.seats} onChange={(v) => setF((x) => ({ ...x, seats: v }))} />}
      </div>
      <Err>{err}</Err>
    </Modal>
  );
}

/** An employee asks for an asset, a tool or a seat */
export function RequestModal({ open, onClose }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const categories = useAssetsStore((s) => s.categories);
  const subs = useAssetsStore((s) => s.subs).filter((s) => s.status === 'active');
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) (setF({ kind: 'tool', category: categories.find((c) => c.kind === 'tool')?.id || '', item: '', reason: '', neededBy: '', subscription: '' }), setErr(''));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v, ...(k === 'kind' ? { category: categories.find((c) => c.kind === v)?.id || '' } : {}), ...(k === 'subscription' ? { item: subs.find((s) => s.id === v) ? `${subs.find((s) => s.id === v).name} seat` : x.item } : {}) }));
  const save = () => {
    const r = act.saveRequest(f);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('assets.req.title')} subtitle={t('assets.req.subtitle')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{t('assets.req.send')}</Btn></>}>
      <div className={grid}>
        <Sel label={t('assets.f.kind')} value={f.kind} onChange={set('kind')}>{['fixed', 'tool', 'subscription'].map((k) => <option key={k} value={k}>{t(`assets.kind.${k}`)}</option>)}</Sel>
        {f.kind === 'subscription' ? (
          <Sel label={t('assets.f.subscription')} value={f.subscription} onChange={set('subscription')}>
            <option value="">{t('assets.req.newService')}</option>
            {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Sel>
        ) : (
          <Sel label={t('assets.f.category')} value={f.category} onChange={set('category')}>{categories.filter((c) => c.kind === f.kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Sel>
        )}
        <div className="sm:col-span-2"><In label={t('assets.f.item')} value={f.item} onChange={set('item')} placeholder={t('assets.req.itemPh')} /></div>
        <div className="sm:col-span-2"><In label={t('assets.f.reason')} value={f.reason} onChange={set('reason')} /></div>
        <In label={t('assets.f.neededBy')} type="date" value={f.neededBy} onChange={set('neededBy')} />
      </div>
      <Err>{err}</Err>
    </Modal>
  );
}

/** Meet an approved request: an asset from stock, or a seat */
export function FulfilModal({ open, onClose, request }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const assets = useAssetsStore((s) => s.assets);
  const subs = useSubs();
  const dir = useDirectory();
  const [pick, setPick] = useState('');
  const [err, setErr] = useState('');
  const options = useMemo(() => {
    if (!request) return [];
    if (request.kind === 'subscription') return subs.filter((s) => s.status === 'active' && seatsFree(s) && !(s.assigned || []).some((x) => x.user === request.requester)).map((s) => ({ id: `sub:${s.id}`, label: `${s.name} · ${s.seats ? `${s.seats - s.assigned.length} free` : 'no seat limit'}`, first: s.id === request.subscription }));
    return assets.filter((a) => a.status === 'in_stock' && a.kind === request.kind).map((a) => ({ id: `asset:${a.id}`, label: `${a.code} · ${a.name}${a.serial ? ` · ${a.serial}` : ''}`, first: a.category === request.category }));
  }, [request, assets, subs]);
  useEffect(() => {
    if (open) (setPick((options.find((o) => o.first) || options[0])?.id || ''), setErr(''));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!request) return null;
  const save = () => {
    const [type, id] = pick.split(':');
    const r = act.fulfil(request.id, type === 'sub' ? { subId: id } : { assetId: id });
    if (r?.error) return setErr(t(`assets.err.${r.error}`));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('assets.fulfil.title', { number: request.number })} subtitle={`${request.item} · ${dir.name(request.requester)}`} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save} disabled={!pick}>{t('assets.fulfil.save')}</Btn></>}>
      {options.length ? (
        <Sel label={request.kind === 'subscription' ? t('assets.fulfil.seat') : t('assets.fulfil.asset')} value={pick} onChange={setPick}>
          {[...options].sort((a, b) => Number(b.first) - Number(a.first)).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Sel>
      ) : (
        <Hint>{t('assets.fulfil.none')}</Hint>
      )}
      <Err>{err}</Err>
    </Modal>
  );
}

export function CountModal({ open, onClose, onDone }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const locations = useAssetsStore((s) => s.settings.locations || []);
  const [f, setF] = useState({});
  useEffect(() => {
    if (open) setF({ title: '', location: locations[0] || '', date: TODAY_ISO });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={open} onClose={onClose} width={460} title={t('assets.count.new')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={() => { const r = act.startCount(f); if (r.count) (onDone?.(r.count), onClose()); }}>{t('assets.count.start')}</Btn></>}>
      <div className="space-y-3">
        <Sel label={t('assets.f.location')} value={f.location} onChange={(v) => setF((x) => ({ ...x, location: v }))}>{locations.map((l) => <option key={l} value={l}>{l}</option>)}</Sel>
        <In label={t('assets.f.countTitle')} value={f.title} onChange={(v) => setF((x) => ({ ...x, title: v }))} placeholder={t('assets.count.titlePh')} />
        <In label={t('assets.f.date')} type="date" value={f.date} onChange={(v) => setF((x) => ({ ...x, date: v }))} />
      </div>
    </Modal>
  );
}

export function CategoryModal({ open, onClose, category }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) (setF(category ? { ...category } : { name: '', code: '', kind: 'fixed', account: '2114', months: 36 }), setErr(''));
  }, [open, category]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    const r = act.saveCategory(f, category?.id);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={500} title={category ? t('assets.cat.edit') : t('assets.cat.new')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={save}>{t('assets.save')}</Btn></>}>
      <div className={grid}>
        <In label={t('assets.f.catName')} value={f.name} onChange={set('name')} />
        <In label={t('assets.f.catCode')} value={f.code} onChange={set('code')} />
        <Sel label={t('assets.f.kind')} value={f.kind} onChange={set('kind')}>{['fixed', 'tool', 'subscription'].map((k) => <option key={k} value={k}>{t(`assets.kind.${k}`)}</option>)}</Sel>
        <In label={t('assets.f.account')} value={f.account} onChange={set('account')} hint={t('assets.cat.accountHint')} />
        <In label={t('assets.f.defaultMonths')} type="number" min="1" value={f.months} onChange={set('months')} />
      </div>
      <Err>{err}</Err>
    </Modal>
  );
}

/** Vendor bill lines from Purchasing not registered yet: each becomes an asset, a tool or a subscription */
export function BillsModal({ open, onClose, onPick }) {
  const { t } = useI18n();
  const money = useMoney();
  const md = useMasterData();
  const bills = useAssetsStore((s) => s.ext.bills);
  const done = useAssetsStore((s) => s.capitalized);
  const fx = md.business.fx || {};
  const toBase = (n, c) => (c === money.cur ? n : money.cur === 'VND' ? n * (fx[c] || 1) : c === 'VND' ? n / (fx[money.cur] || 1) : n);
  const lines = bills.flatMap((b) => (b.lines || []).map((l) => ({ key: `${b.id}:${l.line}`, b, l, unit: round(toBase((Number(l.price) || 0) * (1 - (Number(l.discount) || 0) / 100), b.currency), money.cur) }))).filter((x) => !done.includes(x.key));
  return (
    <Modal open={open} onClose={onClose} width={620} title={t('assets.bills.title')} subtitle={t('assets.bills.subtitle')}>
      {lines.length === 0 ? (
        <p className="rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4">{t('assets.bills.none')}</p>
      ) : (
        <ul className="space-y-2" data-list="bill-lines">
          {lines.map(({ key, b, l, unit }) => (
            <li key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3 shadow-chip" data-bill-line={key}>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-ink">{l.name}</span>
                <span className="block truncate text-[11.5px] text-ink-4">{b.number} · {b.poNumber} · {b.vendorName} · {l.qty} × {money.fmt(unit)}</span>
              </span>
              <span className="flex gap-1.5">
                <Btn variant="soft" onClick={() => onPick({ kind: 'asset', key, b, l, unit })}>{t('assets.bills.asAsset')}</Btn>
                <Btn variant="soft" onClick={() => onPick({ kind: 'sub', key, b, l, unit })}>{t('assets.bills.asSub')}</Btn>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
