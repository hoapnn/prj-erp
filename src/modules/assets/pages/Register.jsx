// Asset register: fixed assets and tools with filters (kind, status, category, location), search, a table on wide
// screens and cards on phones, CSV export, registering by hand or from Purchasing's vendor bills.
import { Download, FileInput, Laptop, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Empty, PageHeader, Reveal, Segmented, cx } from '../../../ui/ui';
import { AssetEditor, BillsModal, SubEditor } from '../components/Modals';
import { KindBadge, Person, StatusPill, downloadCsv, searchCls, selectCls, tableWrap, td, th, trCls, useDirectory, useMoney } from '../components/parts';
import { CURRENT_PERIOD, accumulatedAt, addMonths, nbvAt } from '../logic';
import { ASSET_STATUS, useAssets, useAssetsStore } from '../store';

export default function Register({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const money = useMoney();
  const dir = useDirectory();
  const assets = useAssets();
  const categories = useAssetsStore((s) => s.categories);
  const settings = useAssetsStore((s) => s.settings);
  const [kind, setKind] = useState(params?.kind || 'all');
  const [status, setStatus] = useState(params?.status || 'live');
  const [cat, setCat] = useState('');
  const [loc, setLoc] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null); // {} | { preset }
  const [subEdit, setSubEdit] = useState(null);
  const [bills, setBills] = useState(false);
  useEffect(() => {
    if (params?.create && access.can('assets', 'assets', 'create')) setEdit({});
    if (params?.bills) setBills(true);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const posted = settings.postedThrough || addMonths(CURRENT_PERIOD, -1);
  const s = stripAccents(q.trim().toLowerCase());
  const shown = useMemo(
    () =>
      assets
        .filter((a) => (kind === 'all' || a.kind === kind) && (status === 'all' || (status === 'live' ? a.status !== 'disposed' : a.status === status)) && (!cat || a.category === cat) && (!loc || a.location === loc))
        .filter((a) => !s || stripAccents(`${a.code} ${a.name} ${a.serial} ${a.brand} ${a.model} ${dir.name(a.holder)} ${a.vendorName} ${a.po} ${a.bill}`.toLowerCase()).includes(s))
        .sort((a, b) => a.code.localeCompare(b.code)),
    [assets, kind, status, cat, loc, s, dir],
  );
  const counts = Object.fromEntries(Object.keys(ASSET_STATUS).map((k) => [k, assets.filter((a) => (kind === 'all' || a.kind === kind) && a.status === k).length]));
  const total = shown.reduce((n, a) => n + a.cost, 0);
  const csv = () =>
    downloadCsv('asset-register.csv', [
      ['Code', 'Name', 'Kind', 'Category', 'Serial', 'Brand', 'Model', 'Status', 'Condition', 'Holder', 'Department', 'Location', 'Vendor', 'PO', 'Bill', 'Purchased', 'In service', 'Cost', 'Months', 'Accumulated', 'Book value', 'Warranty until'],
      ...shown.map((a) => [a.code, a.name, a.kind, categories.find((c) => c.id === a.category)?.name, a.serial, a.brand, a.model, a.status, a.condition, dir.name(a.holder) === '—' ? '' : dir.name(a.holder), dir.dept(a.dept)?.name || '', a.location, a.vendorName, a.po, a.bill, a.purchaseDate, a.inServiceDate, a.cost, a.plan?.months, accumulatedAt(a, posted, money.cur), nbvAt(a, posted, money.cur), a.warranty?.until || '']),
    ]);
  const pick = ({ kind: k, key, b, l, unit }) => {
    setBills(false);
    const base = { vendor: b.vendor || '', vendorName: b.vendorName, po: b.poNumber || '', bill: b.number, capitalize: key };
    if (k === 'sub') setSubEdit({ preset: { ...base, name: l.name, price: unit * (Number(l.qty) || 1), cycle: 'monthly', start: b.date } });
    else {
      const c = categories.find((x) => x.kind === (unit >= (settings.threshold || 0) ? 'fixed' : 'tool'));
      setEdit({ preset: { ...base, name: l.name, cost: unit, qty: Number(l.qty) || 1, category: c?.id, months: c?.months, purchaseDate: b.date, inServiceDate: b.date } });
    }
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('assets.name')}
        title={t('assets.reg.title')}
        subtitle={t('assets.reg.subtitle', { count: shown.length, cost: money.fmt(total) })}
        actions={
          <>
            {access.can('assets', 'assets', 'export') && <Btn variant="soft" icon={Download} onClick={csv}>{t('assets.export')}</Btn>}
            {access.can('assets', 'assets', 'create') && <Btn variant="soft" icon={FileInput} onClick={() => setBills(true)}>{t('assets.reg.fromBills')}</Btn>}
            {access.can('assets', 'assets', 'create') && <Btn icon={Plus} onClick={() => setEdit({})}>{t('assets.newAsset')}</Btn>}
          </>
        }
      />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={kind} onChange={setKind} className="bg-[#f1f3f2]" options={[{ value: 'all', label: t('assets.all') }, { value: 'fixed', label: t('assets.kind.fixed') }, { value: 'tool', label: t('assets.kind.tool') }]} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls} aria-label={t('assets.f.status')}>
          <option value="live">{t('assets.reg.live')}</option>
          <option value="all">{t('assets.reg.allStatus')}</option>
          {Object.entries(ASSET_STATUS).map(([k, [label]]) => <option key={k} value={k}>{t(label)} ({counts[k]})</option>)}
        </select>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={selectCls} aria-label={t('assets.f.category')}>
          <option value="">{t('assets.reg.allCategories')}</option>
          {categories.filter((c) => c.kind !== 'subscription' && (kind === 'all' || c.kind === kind)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={loc} onChange={(e) => setLoc(e.target.value)} className={cx(selectCls, 'max-w-full')} aria-label={t('assets.f.location')}>
          <option value="">{t('assets.reg.allLocations')}</option>
          {(settings.locations || []).map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <div className="relative ml-auto w-full sm:w-[260px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('assets.reg.search')} aria-label={t('assets.reg.search')} className={searchCls} />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={Laptop} title={t('assets.reg.empty')} text={t('assets.reg.emptyText')} />
        ) : (
          <>
            <div className={cx(tableWrap, 'hidden md:block')}>
              <table className="w-full min-w-[900px] text-left text-[12.5px]">
                <thead>
                  <tr>
                    {['code', 'asset', 'status', 'holder', 'location'].map((k) => <th key={k} className={th}>{t(`assets.reg.col.${k}`)}</th>)}
                    <th className={cx(th, 'text-right')}>{t('assets.reg.col.cost')}</th>
                    <th className={cx(th, 'text-right')}>{t('assets.reg.col.nbv')}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((a) => (
                    <tr key={a.id} onClick={() => onNavigate('assets-asset', { asset: a.id })} className={trCls} data-asset={a.code}>
                      <td className={cx(td, 'font-semibold text-ink')}>{a.code}</td>
                      <td className={td}>
                        <span className="flex items-center gap-2.5">
                          <KindBadge kind={a.kind} size={28} />
                          <span className="min-w-0">
                            <span className="block max-w-[280px] truncate font-semibold text-ink">{a.name}</span>
                            <span className="block truncate text-[11px] text-ink-4">{[a.serial, categories.find((c) => c.id === a.category)?.name].filter(Boolean).join(' · ')}</span>
                          </span>
                        </span>
                      </td>
                      <td className={td}><StatusPill status={a.status} /></td>
                      <td className={td}>{a.holder ? <Person id={a.holder} /> : <span className="text-ink-4">—</span>}</td>
                      <td className={cx(td, 'text-ink-3')}>{a.location || '—'}</td>
                      <td className={cx(td, 'text-right font-semibold tabular-nums')}>{money.fmt(a.cost)}</td>
                      <td className={cx(td, 'text-right font-bold tabular-nums')}>{a.status === 'disposed' ? '—' : money.fmt(nbvAt(a, posted, money.cur))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-2 md:hidden">
              {shown.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onNavigate('assets-asset', { asset: a.id })} className="flex w-full items-start gap-3 rounded-2xl bg-white p-3 text-left shadow-chip" data-asset={a.code}>
                    <KindBadge kind={a.kind} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate text-[13px] font-semibold text-ink">{a.name}</span>
                        <StatusPill status={a.status} />
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-ink-4">{a.code}{a.serial ? ` · ${a.serial}` : ''}</span>
                      <span className="mt-1 flex items-center justify-between gap-2 text-[12px]">
                        <span className="min-w-0 truncate text-ink-3">{a.holder ? dir.name(a.holder) : a.location || '—'}</span>
                        <b className="shrink-0 tabular-nums">{money.fmt(a.status === 'disposed' ? a.cost : nbvAt(a, posted, money.cur))}</b>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Reveal>
      <p className="mt-3 text-[11.5px] text-ink-4">{t('assets.reg.note', { period: posted, date: fmtDay(`${posted}-01`) })}</p>
      <AssetEditor open={!!edit} onClose={() => setEdit(null)} preset={edit?.preset} onSaved={(a) => a && onNavigate('assets-asset', { asset: a.id })} />
      <SubEditor open={!!subEdit} onClose={() => setSubEdit(null)} preset={subEdit?.preset} onSaved={(x) => x && onNavigate('assets-subscription', { sub: x.id })} />
      <BillsModal open={bills} onClose={() => setBills(false)} onPick={pick} />
    </div>
  );
}
