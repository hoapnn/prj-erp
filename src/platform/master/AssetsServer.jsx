// Fixed assets and tools on the server: register, monthly depreciation runs, categories, disposal. The server computes
// the plan (straight line by month), runs month by month in order, and posts the ledger entries.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData } from '../store';
import Drawer from '../../ui/Drawer';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../ui/ui';
import AssetMaintenance from './AssetMaintenance';
import AssetSubscriptions from './AssetSubscriptions';
import { FormModal, LoadError, NeedsServer, Row, useAct, useLoad, useMasterApi } from './kit';
import './messages.assets';

const n = (x) => Number(x) || 0;
const day = (x) => String(x).slice(0, 10);

export default function AssetsServer() {
  const api = useMasterApi();
  return api ? <AssetsPage api={api} /> : <NeedsServer />;
}
function useMoney() {
  const md = useMasterData();
  return (x) => fmtMoney(n(x), md.business.currency);
}

function AssetsPage({ api }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('register');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('master.eyebrow')} title={t('assetsrv.title')} subtitle={t('assetsrv.subtitle')} />
      <Reveal className="mt-5">
        <Segmented value={tab} onChange={setTab} options={['register', 'runs', 'maintenance', 'subscriptions', 'categories'].map((k) => ({ value: k, label: t(`assetsrv.tab.${k}`) }))} />
      </Reveal>
      {tab === 'register' && <Register api={api} />}
      {tab === 'runs' && <Runs api={api} />}
      {tab === 'maintenance' && <AssetMaintenance api={api} />}
      {tab === 'subscriptions' && <AssetSubscriptions api={api} />}
      {tab === 'categories' && <Categories api={api} />}
    </div>
  );
}

function Register({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useMoney();
  const [status, setStatus] = useState('active');
  const list = useLoad(() => api.get(`/assets/items${status ? `?status=${status}` : ''}`), [api, status]);
  const cats = useLoad(() => api.get('/assets/categories'), [api]);
  const [form, setForm] = useState(false);
  const [openId, setOpenId] = useState(null);
  const rows = list.data || [];
  const catOpts = (cats.data || []).filter((c) => c.active).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }));
  return (
    <>
      <Reveal i={1} className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={status} onChange={setStatus} options={[{ value: 'active', label: t('assetsrv.status.active') }, { value: 'disposed', label: t('assetsrv.status.disposed') }, { value: '', label: t('master.all') }]} />
        <Btn icon={Plus} onClick={() => setForm(true)} disabled={!catOpts.length}>{t('assetsrv.newAsset')}</Btn>
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('assetsrv.noAssets')} text="" />}
        {rows.map((a) => (
          <button key={a.id} type="button" onClick={() => setOpenId(a.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{a.name}</p>
                <p className="text-[11.5px] text-ink-4">{a.code} · {t(`assetsrv.kind.${a.kind}`)} · {a.months} {t('assetsrv.months')}</p>
              </div>
              <p className="w-[120px] text-right text-[12px] tabular-nums text-ink-3">{t('assetsrv.cost')} {money(a.cost)}</p>
              <p className="w-[130px] text-right text-[12.5px] font-semibold tabular-nums text-ink">{t('assetsrv.nbv')} {money(a.nbv)}</p>
              <Pill tone={a.status === 'active' ? 'green' : 'grey'}>{t(`assetsrv.status.${a.status}`)}</Pill>
            </Card>
          </button>
        ))}
      </Reveal>
      <AssetDrawer api={api} id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} money={money} />
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('assetsrv.newAsset')}
        subtitle={t('assetsrv.newHint')}
        fields={[
          { key: 'code', label: t('master.code'), required: true },
          { key: 'name', label: t('master.name'), required: true },
          { key: 'categoryId', label: t('assetsrv.category'), type: 'select', options: catOpts, default: catOpts[0]?.value, required: true },
          { key: 'cost', label: t('assetsrv.cost'), type: 'number', required: true },
          { key: 'residual', label: t('assetsrv.residual'), type: 'number' },
          { key: 'acquiredOn', label: t('assetsrv.acquiredOn'), type: 'date', required: true },
          { key: 'serial', label: t('assetsrv.serial') },
          { key: 'openAccumulated', label: t('assetsrv.openAccumulated'), type: 'number', hint: t('assetsrv.openHint') },
          { key: 'openDate', label: t('assetsrv.openDate'), type: 'date' },
          { key: 'offsetAccount', label: t('assetsrv.offsetAccount') },
          { key: 'startPeriod', label: t('assetsrv.startPeriod') },
          { key: 'monthsLeft', label: t('assetsrv.monthsLeft'), type: 'number' },
        ]}
        onSubmit={(v) => act(() => api.post('/assets/items', {
          code: v.code, name: v.name, categoryId: v.categoryId, cost: n(v.cost), residual: n(v.residual), acquiredOn: v.acquiredOn, serial: v.serial || '',
          ...(v.startPeriod ? { startPeriod: String(v.startPeriod).trim() } : {}),
          ...(n(v.monthsLeft) > 0 ? { months: n(v.monthsLeft) } : {}),
          ...(n(v.openAccumulated) > 0 ? { opening: { accumulated: n(v.openAccumulated), date: v.openDate, offsetAccount: String(v.offsetAccount || '').trim() } } : {}),
        }, crypto.randomUUID()).then((r) => (list.reload(), setOpenId(r.id), true)), t('master.saved'))}
      />
    </>
  );
}

function AssetDrawer({ api, id, onClose, onChanged, money }) {
  const { t } = useI18n();
  const act = useAct();
  const d = useLoad(() => (id ? api.get(`/assets/items/${id}`) : null), [api, id]);
  const a = id ? d.data : null;
  const [dispose, setDispose] = useState(false);
  const [buy, setBuy] = useState(false);
  const suppliers = useLoad(() => (buy ? api.get('/partners?role=supplier&limit=200') : Promise.resolve([])), [api, buy]);
  return (
    <Drawer open={!!id} onClose={onClose} width={520} label={a?.code}>
      {a && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{a.code}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{a.name}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5"><Pill tone={a.status === 'active' ? 'green' : 'grey'}>{t(`assetsrv.status.${a.status}`)}</Pill><Pill tone="blue">{t(`assetsrv.kind.${a.kind}`)}</Pill></div>
          <section className="mt-4">
            <Row label={t('assetsrv.cost')}>{money(a.cost)}</Row>
            <Row label={t('assetsrv.residual')}>{money(a.residual)}</Row>
            <Row label={t('assetsrv.plan')}>{a.start_period} · {a.months} {t('assetsrv.months')}</Row>
            <Row label={t('assetsrv.accumulated')}>{money(a.accumulated)}</Row>
            <Row label={t('assetsrv.nbv')}>{money(a.nbv)}</Row>
            <Row label={t('assetsrv.acquiredOn')}>{day(a.acquired_on)}</Row>
            <Row label={t('assetsrv.postingLabel')}>{t(`assetsrv.posting.${a.posting}`)}</Row>
          </section>
          {a.disposal && (
            <section className="mt-5">
              <p className="text-[12px] font-semibold text-ink-2">{t('assetsrv.disposal')} · {day(a.disposal.date)} · {t(`assetsrv.method.${a.disposal.method}`)}</p>
              <Row label={t('assetsrv.proceeds')}>{money(a.disposal.proceeds)}</Row>
              <Row label={t('assetsrv.costs')}>{money(a.disposal.costs)}</Row>
              <Row label={t('assetsrv.gain')}>{money(a.disposal.gain)}</Row>
            </section>
          )}
          {a.history.length > 0 && <section className="mt-5 text-[12px] text-ink-3">{a.history.map((h) => <p key={h.period}>{h.period} · {money(h.amount)}</p>)}</section>}
          {a.status === 'active' && (
            <div className="mt-6 flex flex-wrap gap-2">
              {a.posting === 'none' && <Btn variant="soft" onClick={() => setBuy(true)}>{t('assetsrv.acquire')}</Btn>}
              <Btn variant="soft" onClick={() => setDispose(true)}>{t('assetsrv.dispose')}</Btn>
            </div>
          )}
          <FormModal
            open={buy}
            onClose={() => setBuy(false)}
            title={t('assetsrv.acquire')}
            subtitle={t('assetsrv.acquireHint')}
            initial={{ source: 'bank' }}
            fields={[
              { key: 'source', label: t('assetsrv.source'), type: 'select', options: ['payable', 'bank', 'cash'].map((k) => ({ value: k, label: t(`assetsrv.sources.${k}`) })) },
              { key: 'partnerId', label: t('assetsrv.supplier'), type: 'select', optional: true, options: (suppliers.data || []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })) },
              { key: 'vat', label: t('assetsrv.vatIn'), type: 'number' },
              { key: 'date', label: t('assetsrv.date'), type: 'date' },
            ]}
            onSubmit={(v) => act(() => api.post(`/assets/items/${id}/acquire`, { source: v.source, ...(v.source === 'payable' && v.partnerId ? { partnerId: v.partnerId } : {}), vat: n(v.vat), ...(v.date ? { date: v.date } : {}), version: a.version }, crypto.randomUUID()).then(() => (d.reload(), onChanged(), true)), t('assetsrv.acquired'))}
          />
          <FormModal
            open={dispose}
            onClose={() => setDispose(false)}
            title={t('assetsrv.dispose')}
            subtitle={t('assetsrv.disposeHint')}
            initial={{ method: 'sale' }}
            fields={[
              { key: 'method', label: t('assetsrv.methodLabel'), type: 'select', options: ['sale', 'scrap', 'donation', 'write_off'].map((k) => ({ value: k, label: t(`assetsrv.method.${k}`) })) },
              { key: 'date', label: t('assetsrv.date'), type: 'date' },
              { key: 'proceeds', label: t('assetsrv.proceeds'), type: 'number' },
              { key: 'costs', label: t('assetsrv.costs'), type: 'number' },
            ]}
            onSubmit={(v) => act(() => api.post(`/assets/items/${id}/dispose`, { method: v.method, ...(v.date ? { date: v.date } : {}), proceeds: n(v.proceeds), costs: n(v.costs), version: a.version }, crypto.randomUUID()).then(() => (d.reload(), onChanged(), true)), t('assetsrv.disposed'))}
          />
        </div>
      )}
    </Drawer>
  );
}

function Runs({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useMoney();
  const list = useLoad(() => api.get('/assets/runs'), [api]);
  const [form, setForm] = useState(false);
  const rows = list.data || [];
  return (
    <>
      <Reveal i={1} className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[560px] text-[12.5px] text-ink-3">{t('assetsrv.runHint')}</p>
        <Btn icon={Plus} onClick={() => setForm(true)}>{t('assetsrv.runPeriod')}</Btn>
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('assetsrv.noRuns')} text="" />}
        {rows.map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[160px] flex-1">
              <p className="text-[13px] font-bold text-ink">{r.period}</p>
              <p className="text-[11.5px] text-ink-4">{t('assetsrv.runAssets', { count: r.assets })}</p>
            </div>
            <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(r.total)}</p>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('assetsrv.runPeriod')}
        subtitle={t('assetsrv.runHint')}
        fields={[{ key: 'period', label: t('assetsrv.month'), required: true }]}
        onSubmit={(v) => act(() => api.post('/assets/runs', { period: String(v.period).trim() }, crypto.randomUUID()).then(() => (list.reload(), true)), t('assetsrv.runDone'))}
      />
    </>
  );
}

function Categories({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const list = useLoad(() => api.get('/assets/categories'), [api]);
  const [form, setForm] = useState(false);
  const rows = list.data || [];
  return (
    <>
      <Reveal i={1} className="mt-4 flex justify-end"><Btn icon={Plus} onClick={() => setForm(true)}>{t('assetsrv.newCategory')}</Btn></Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('assetsrv.noCategories')} text="" />}
        {rows.map((c) => (
          <Card key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[200px] flex-1">
              <p className="text-[13px] font-bold text-ink">{c.name}</p>
              <p className="text-[11.5px] text-ink-4">{c.code} · {t(`assetsrv.kind.${c.kind}`)} · {c.asset_account} · {c.default_months} {t('assetsrv.months')}</p>
            </div>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('assetsrv.newCategory')}
        subtitle={t('assetsrv.categoryHint')}
        initial={{ kind: 'fixed', assetAccount: '211', defaultMonths: 36 }}
        fields={[
          { key: 'code', label: t('master.code'), required: true },
          { key: 'name', label: t('master.name'), required: true },
          { key: 'kind', label: t('assetsrv.kindLabel'), type: 'select', options: ['fixed', 'tool'].map((k) => ({ value: k, label: t(`assetsrv.kind.${k}`) })) },
          { key: 'assetAccount', label: t('assetsrv.account'), hint: t('assetsrv.accountHint') },
          { key: 'defaultMonths', label: t('assetsrv.defaultMonths'), type: 'number', required: true },
        ]}
        onSubmit={(v) => act(() => api.post('/assets/categories', { code: v.code, name: v.name, kind: v.kind, ...(v.kind === 'fixed' ? { assetAccount: v.assetAccount } : {}), defaultMonths: n(v.defaultMonths) }, crypto.randomUUID()).then(() => (list.reload(), true)), t('master.saved'))}
      />
    </>
  );
}
