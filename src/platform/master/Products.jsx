// Products on the server: catalogue, categories, unit conversions and price lists with quantity tiers.
// A stopped product (or one not for sale) can't be put on a new order line; old documents keep it.
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData } from '../store';
import Drawer from '../../ui/Drawer';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, Row, clean, useAct, useDebounced, useLoad, useMasterApi } from './kit';
import './messages';

const VAT = ['exempt', '0', '5', '8', '10'];

export default function Products() {
  const api = useMasterApi();
  return api ? <ProductsPage api={api} /> : <NeedsServer />;
}

function ProductsPage({ api }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('products');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('master.eyebrow')} title={t('master.products.title')} subtitle={t('master.products.subtitle')} />
      <Reveal className="mt-5">
        <Segmented value={tab} onChange={setTab} options={['products', 'categories', 'lists'].map((k) => ({ value: k, label: t(`master.products.tab.${k}`) }))} />
      </Reveal>
      {tab === 'products' && <ProductList api={api} />}
      {tab === 'categories' && <Categories api={api} />}
      {tab === 'lists' && <PriceLists api={api} />}
    </div>
  );
}

function ProductList({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const md = useMasterData();
  const money = (n) => fmtMoney(Number(n), md.business.currency);
  const [q, setQ] = useState('');
  const [state, setState] = useState('active');
  const dq = useDebounced(q);
  const cats = useLoad(() => api.get('/product-categories'), [api]);
  const list = useLoad(() => api.get(`/products?limit=300${dq ? `&q=${encodeURIComponent(dq)}` : ''}${state === 'all' ? '' : `&active=${state === 'active'}`}`), [api, dq, state]);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null);
  const catOpts = (cats.data || []).filter((c) => c.active).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }));
  const catName = (id) => (cats.data || []).find((c) => c.id === id)?.name;
  const rows = list.data || [];
  const save = (v) =>
    act(async () => {
      const body = clean({ ...v, categoryId: v.categoryId || null, barcode: v.barcode?.trim() || null });
      const p = form.product ? await api.patch(`/products/${form.product.id}`, { ...body, code: undefined, version: form.product.version }) : await api.post('/products', body, crypto.randomUUID());
      list.reload();
      setOpenId(p.id);
      return p;
    }, t('master.saved'));
  return (
    <>
      <Reveal i={1} className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('master.products.search')} aria-label={t('master.products.search')} className={`${inputCls} pl-9`} />
        </div>
        <Segmented value={state} onChange={setState} options={[{ value: 'active', label: t('master.active') }, { value: 'stopped', label: t('master.stopped') }, { value: 'all', label: t('master.all') }]} />
        <Btn icon={Plus} onClick={() => setForm({})}>{t('master.products.new')}</Btn>
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty icon={Search} title={t('master.products.empty')} text="" />}
        {rows.map((p) => (
          <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{p.name}</p>
                <p className="text-[11.5px] text-ink-4">{p.code} · {catName(p.category_id) || '—'} · {p.unit || '—'}{p.barcode ? ` · ${p.barcode}` : ''}</p>
              </div>
              <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(p.unit_price)}</p>
              <div className="flex gap-1.5">
                <Pill tone={p.kind === 'service' ? 'blue' : 'grey'}>{t(`master.products.kind.${p.kind}`)}</Pill>
                {!p.sellable && <Pill tone="amber">{t('master.products.notSellable')}</Pill>}
                {!p.active && <Pill tone="red">{t('master.stopped')}</Pill>}
              </div>
            </Card>
          </button>
        ))}
      </Reveal>
      <ProductDrawer api={api} id={openId} onClose={() => setOpenId(null)} onEdit={(product) => setForm({ product })} onChanged={list.reload} catName={catName} money={money} />
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.product ? t('master.products.edit') : t('master.products.new')}
        initial={form?.product ? { ...form.product, categoryId: form.product.category_id ?? '', unitPrice: Number(form.product.unit_price), vatCode: form.product.vat_code, barcode: form.product.barcode ?? '' } : { kind: 'goods', vatCode: '10', unitPrice: 0, sellable: true, purchasable: true }}
        fields={[
          { key: 'code', label: t('master.code'), required: true, disabled: !!form?.product },
          { key: 'name', label: t('master.name'), required: true },
          { key: 'kind', label: t('master.products.kindLabel'), type: 'select', options: ['goods', 'service'].map((k) => ({ value: k, label: t(`master.products.kind.${k}`) })) },
          { key: 'categoryId', label: t('master.products.category'), type: 'select', optional: true, options: catOpts },
          { key: 'unit', label: t('master.products.unit') },
          { key: 'unitPrice', label: t('master.products.price'), type: 'number' },
          { key: 'vatCode', label: 'VAT', type: 'select', options: VAT.map((v) => ({ value: v, label: v === 'exempt' ? t('master.products.exempt') : `${v}%` })) },
          { key: 'barcode', label: t('master.products.barcode'), hint: t('master.products.barcodeHint') },
          { key: 'sellable', label: t('master.products.sellable'), type: 'bool' },
          { key: 'purchasable', label: t('master.products.purchasable'), type: 'bool' },
          { key: 'description', label: t('master.products.description'), type: 'textarea' },
        ]}
        onSubmit={save}
      />
    </>
  );
}

function ProductDrawer({ api, id, onClose, onEdit, onChanged, catName, money }) {
  const { t } = useI18n();
  const act = useAct();
  const d = useLoad(() => (id ? api.get(`/products/${id}`) : null), [api, id]);
  const p = id ? d.data : null;
  const [uom, setUom] = useState(null);
  const [stopping, setStopping] = useState(false);
  const refresh = () => (d.reload(), onChanged());
  const setActive = (active, reason) => act(() => api.patch(`/products/${p.id}`, { version: p.version, active, stoppedReason: reason || null }).then(() => (refresh(), true)), t('master.saved'));
  return (
    <Drawer open={!!id} onClose={onClose} width={540} label={p?.name}>
      {p && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{p.code} · {catName(p.category_id) || '—'}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{p.name}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={p.kind === 'service' ? 'blue' : 'grey'}>{t(`master.products.kind.${p.kind}`)}</Pill>
            {!p.sellable && <Pill tone="amber">{t('master.products.notSellable')}</Pill>}
            {!p.active && <Pill tone="red">{t('master.stopped')}</Pill>}
          </div>
          <div className="mt-4">
            <Row label={t('master.products.price')}>{money(p.unit_price)}</Row>
            <Row label={t('master.products.unit')}>{p.unit}</Row>
            <Row label="VAT">{p.vat_code === 'exempt' ? t('master.products.exempt') : `${p.vat_code}%`}</Row>
            <Row label={t('master.products.barcode')}>{p.barcode}</Row>
            <Row label={t('master.products.purchasable')}>{p.purchasable ? t('master.yes') : t('master.no')}</Row>
            {p.description && <Row label={t('master.products.description')}>{p.description}</Row>}
            {!p.active && <Row label={t('master.partners.stoppedReason')}>{p.stopped_reason}</Row>}
          </div>
          <div className="mt-4 flex gap-2">
            <Btn variant="soft" onClick={() => onEdit(p)}>{t('master.edit')}</Btn>
            <Btn variant="soft" onClick={() => (p.active ? setStopping(true) : setActive(true))}>{p.active ? t('master.products.stop') : t('master.resume')}</Btn>
          </div>
          <section className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-bold uppercase tracking-wide text-ink-3">{t('master.products.uoms')}</h3>
              <Btn variant="soft" icon={Plus} onClick={() => setUom({})}>{t('master.add')}</Btn>
            </div>
            {p.uoms.length === 0 && <p className="text-[12.5px] text-ink-4">{t('master.none')}</p>}
            {p.uoms.map((u) => (
              <Row key={u.id} label={`1 ${u.unit}`}>{Number(u.factor)} {p.unit}</Row>
            ))}
          </section>
          <section className="mt-6">
            <h3 className="mb-2 text-[12px] font-bold uppercase tracking-wide text-ink-3">{t('master.products.tiers')}</h3>
            {p.prices.length === 0 && <p className="text-[12.5px] text-ink-4">{t('master.none')}</p>}
            {p.prices.map((r) => (
              <Row key={r.id} label={`${r.price_list_code} · ≥ ${Number(r.min_qty)}`}>{fmtMoney(Number(r.unit_price), String(r.currency).trim())}</Row>
            ))}
          </section>
        </div>
      )}
      <FormModal open={stopping} onClose={() => setStopping(false)} title={t('master.products.stop')} fields={[{ key: 'reason', label: t('master.partners.stopReason'), type: 'textarea', required: true }]} onSubmit={(v) => setActive(false, v.reason)} />
      <FormModal
        open={!!uom}
        onClose={() => setUom(null)}
        title={t('master.products.addUom')}
        fields={[
          { key: 'unit', label: t('master.products.unit'), required: true },
          { key: 'factor', label: t('master.products.factor', { unit: p?.unit || '' }), type: 'number', required: true },
        ]}
        onSubmit={(v) => act(() => api.post(`/products/${p.id}/uoms`, v, crypto.randomUUID()).then(() => (refresh(), true)), t('master.saved'))}
      />
    </Drawer>
  );
}

function Categories({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const cats = useLoad(() => api.get('/product-categories'), [api]);
  const [form, setForm] = useState(null);
  const rows = cats.data || [];
  const depth = (c) => (c.parent_id ? 1 + depth(rows.find((x) => x.id === c.parent_id) || {}) : 0);
  const byCode = [...rows].sort((a, b) => a.code.localeCompare(b.code));
  const save = (v) =>
    act(async () => {
      if (form.cat) await api.patch(`/product-categories/${form.cat.id}`, { version: form.cat.version, name: v.name, parentId: v.parentId || null });
      else await api.post('/product-categories', { code: v.code, name: v.name, parentId: v.parentId || null }, crypto.randomUUID());
      cats.reload();
      return true;
    }, t('master.saved'));
  return (
    <>
      <Reveal i={1} className="mt-4 flex justify-end">
        <Btn icon={Plus} onClick={() => setForm({})}>{t('master.products.newCategory')}</Btn>
      </Reveal>
      <LoadError error={cats.error} onRetry={cats.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!cats.loading && rows.length === 0 && <Empty title={t('master.products.noCategory')} text="" />}
        {byCode.map((c) => (
          <Card key={c.id} className={`flex items-center justify-between gap-3 p-3.5 ${c.active ? '' : 'opacity-60'}`} style={{ marginLeft: Math.min(depth(c), 3) * 16 }}>
            <p className="text-[13px] text-ink"><span className="font-bold">{c.name}</span> <span className="text-ink-4">{c.code}</span></p>
            <div className="flex gap-1.5">
              <Btn variant="soft" onClick={() => setForm({ cat: c })}>{t('master.edit')}</Btn>
              <Btn variant="soft" onClick={() => act(() => api.patch(`/product-categories/${c.id}`, { version: c.version, active: !c.active }).then(cats.reload), t('master.saved'))}>{c.active ? t('master.stop') : t('master.resume')}</Btn>
            </div>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.cat ? t('master.edit') : t('master.products.newCategory')}
        initial={form?.cat ? { code: form.cat.code, name: form.cat.name, parentId: form.cat.parent_id ?? '' } : {}}
        fields={[
          { key: 'code', label: t('master.code'), required: true, disabled: !!form?.cat },
          { key: 'name', label: t('master.name'), required: true },
          { key: 'parentId', label: t('master.products.parent'), type: 'select', optional: true, options: rows.filter((c) => c.active && c.id !== form?.cat?.id).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` })) },
        ]}
        onSubmit={save}
      />
    </>
  );
}

function PriceLists({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const lists = useLoad(() => api.get('/price-lists'), [api]);
  const products = useLoad(() => api.get('/products?limit=500&active=true&sellable=true'), [api]);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(false);
  const detail = useLoad(() => (openId ? api.get(`/price-lists/${openId}`) : null), [api, openId]);
  const [item, setItem] = useState(false);
  const cur = openId ? detail.data : null;
  const rows = lists.data || [];
  const prodOpts = (products.data || []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }));
  return (
    <>
      <Reveal i={1} className="mt-4 flex justify-end">
        <Btn icon={Plus} onClick={() => setForm(true)}>{t('master.products.newList')}</Btn>
      </Reveal>
      <LoadError error={lists.error} onRetry={lists.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!lists.loading && rows.length === 0 && <Empty title={t('master.products.noList')} text={t('master.products.noListText')} />}
        {rows.map((l) => (
          <button key={l.id} type="button" onClick={() => setOpenId(l.id)} className="block w-full text-left">
            <Card className={`flex flex-wrap items-center justify-between gap-3 p-3.5 transition hover:shadow-card ${l.active ? '' : 'opacity-60'}`}>
              <div>
                <p className="text-[13px] font-bold text-ink">{l.name}</p>
                <p className="text-[11.5px] text-ink-4">{l.code} · {String(l.currency).trim()} · {l.valid_from}{l.valid_to ? ` → ${l.valid_to}` : ''} · {t('master.products.itemCount', { count: l.item_count })}</p>
              </div>
              <div className="flex gap-1.5">
                {l.is_default && <Pill tone="green">{t('master.products.default')}</Pill>}
                {!l.active && <Pill tone="red">{t('master.stopped')}</Pill>}
              </div>
            </Card>
          </button>
        ))}
      </Reveal>
      <Drawer open={!!openId} onClose={() => setOpenId(null)} width={560} label={cur?.name}>
        {cur && (
          <div className="p-6">
            <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{cur.code} · {String(cur.currency).trim()}</p>
            <h2 className="mt-1 text-[20px] font-bold text-ink">{cur.name}</h2>
            <div className="mt-4">
              <Row label={t('master.products.validFrom')}>{cur.valid_from}</Row>
              <Row label={t('master.products.validTo')}>{cur.valid_to}</Row>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Btn variant="soft" onClick={() => act(() => api.patch(`/price-lists/${cur.id}`, { version: cur.version, isDefault: !cur.is_default }).then(() => (detail.reload(), lists.reload(), true)), t('master.saved'))}>{cur.is_default ? t('master.products.unsetDefault') : t('master.products.setDefault')}</Btn>
              <Btn variant="soft" onClick={() => act(() => api.patch(`/price-lists/${cur.id}`, { version: cur.version, active: !cur.active }).then(() => (detail.reload(), lists.reload(), true)), t('master.saved'))}>{cur.active ? t('master.stop') : t('master.resume')}</Btn>
            </div>
            <section className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-ink-3">{t('master.products.tiers')}</h3>
                <Btn variant="soft" icon={Plus} onClick={() => setItem(true)}>{t('master.add')}</Btn>
              </div>
              {cur.items.length === 0 && <p className="text-[12.5px] text-ink-4">{t('master.none')}</p>}
              {cur.items.map((i) => (
                <Row key={i.id} label={`${i.product_code} · ${i.product_name} · ≥ ${Number(i.min_qty)}`}>{fmtMoney(Number(i.unit_price), String(cur.currency).trim())}</Row>
              ))}
            </section>
          </div>
        )}
        <FormModal
          open={item}
          onClose={() => setItem(false)}
          title={t('master.products.addTier')}
          initial={{ minQty: 1 }}
          fields={[
            { key: 'productId', label: t('master.products.product'), type: 'select', required: true, optional: true, options: prodOpts },
            { key: 'minQty', label: t('master.products.minQty'), type: 'number', required: true },
            { key: 'unitPrice', label: t('master.products.price'), type: 'number', required: true },
          ]}
          onSubmit={(v) => act(() => api.post(`/price-lists/${cur.id}/items`, v, crypto.randomUUID()).then(() => (detail.reload(), lists.reload(), true)), t('master.saved'))}
        />
      </Drawer>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('master.products.newList')}
        initial={{ currency: 'VND', isDefault: false }}
        fields={[
          { key: 'code', label: t('master.code'), required: true },
          { key: 'name', label: t('master.name'), required: true },
          { key: 'currency', label: t('master.currency'), required: true, hint: t('master.currencyHint') },
          { key: 'validFrom', label: t('master.products.validFrom'), type: 'date' },
          { key: 'validTo', label: t('master.products.validTo'), type: 'date' },
          { key: 'isDefault', label: t('master.products.default'), type: 'bool' },
        ]}
        onSubmit={(v) => act(async () => { const l = await api.post('/price-lists', clean({ ...v, currency: String(v.currency).toUpperCase() }), crypto.randomUUID()); lists.reload(); setOpenId(l.id); return true; }, t('master.saved'))}
      />
    </>
  );
}
