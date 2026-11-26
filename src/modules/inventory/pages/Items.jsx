// Items: what the company stocks, with stock on hand, value and reorder level. Click an item for detail.
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, inputCls } from '../../../ui/ui';
import ItemModal from '../components/ItemModal';
import { isLow, qtyOf, useInv, useInvActions, useStock } from '../store';

export default function Items({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useInvActions();
  const items = useInv((s) => s.items);
  const warehouses = useInv((s) => s.warehouses);
  const moves = useInv((s) => s.moves);
  const stock = useStock();
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [modal, setModal] = useState(false);
  useEffect(() => {
    if (params?.item) setOpenId(params.item);
  }, [params?.item]);
  const money = (n) => fmtMoney(n, md.business.currency);
  const s = stripAccents(q.trim().toLowerCase());
  const rows = useMemo(
    () => items.filter((i) => !s || stripAccents(`${i.code} ${i.name} ${i.category}`.toLowerCase()).includes(s)).map((i) => {
      const qty = qtyOf(stock, i.id);
      return { ...i, qty, value: Math.max(0, qty) * i.cost, low: isLow(i, qty) };
    }),
    [items, stock, s],
  );
  const cur = items.find((i) => i.id === openId);
  const curMoves = cur ? moves.filter((m) => m.status !== 'rejected' && m.lines.some((l) => l.item === cur.id)).slice(0, 8) : [];
  const canEdit = access.can('inventory', 'items', 'edit');
  const deletable = cur && !moves.some((m) => m.lines.some((l) => l.item === cur.id));
  const openEdit = (it) => {
    setEditing(it);
    setModal(true);
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('inventory.name')}
        title={t('inventory.items.title')}
        subtitle={t('inventory.items.subtitle', { count: items.length })}
        actions={access.can('inventory', 'items', 'create') && <Btn icon={Plus} onClick={() => { setEditing(null); setModal(true); }}>{t('inventory.items.new')}</Btn>}
      />
      <Reveal className="relative mt-5">
        <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('inventory.items.search')} aria-label={t('inventory.items.search')} className={`${inputCls} pl-9`} />
      </Reveal>
      <Reveal i={1} className="mt-4 space-y-2">
        {rows.length === 0 && <Empty icon={Search} title={t('inventory.items.empty')} text="" />}
        {rows.map((r) => (
          <button key={r.id} type="button" onClick={() => setOpenId(r.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{r.name}</p>
                <p className="text-[11.5px] text-ink-4">{r.code} · {r.category || '—'} · {r.unit}</p>
              </div>
              <div className="text-right text-[12.5px]">
                <p className="font-semibold tabular-nums text-ink">{r.qty} {r.unit}</p>
                <p className="text-[11.5px] text-ink-4">{t('inventory.items.reorderAt', { qty: r.reorder })}</p>
              </div>
              <p className="w-[120px] text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(r.value)}</p>
              <Pill tone={r.qty <= 0 ? 'red' : r.low ? 'amber' : 'green'}>{r.qty <= 0 ? t('inventory.status.out') : r.low ? t('inventory.status.low') : t('inventory.status.ok')}</Pill>
            </Card>
          </button>
        ))}
      </Reveal>
      <Drawer open={!!cur} onClose={() => setOpenId(null)} width={540} label={cur?.name}>
        {cur && (
          <div className="p-6">
            <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{cur.code} · {cur.category || '—'}</p>
            <h2 className="mt-1 text-[22px] font-bold tracking-[-0.02em] text-ink">{cur.name}</h2>
            <p className="mt-1 text-[12.5px] text-ink-3">
              {cur.product ? t('inventory.item.sold', { name: md.products.find((p) => p.id === cur.product)?.name || '' }) : t('inventory.item.notSoldLong')}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-3">
              <Card className="p-3.5"><p className="text-[11.5px] text-ink-4">{t('inventory.items.onHand')}</p><p className="mt-1 text-[18px] font-bold tabular-nums">{qtyOf(stock, cur.id)} <span className="text-[11.5px] text-ink-4">{cur.unit}</span></p></Card>
              <Card className="p-3.5"><p className="text-[11.5px] text-ink-4">{t('inventory.items.unitCost')}</p><p className="mt-1 text-[18px] font-bold tabular-nums">{money(cur.cost)}</p></Card>
              <Card className="p-3.5"><p className="text-[11.5px] text-ink-4">{t('inventory.items.reorder')}</p><p className="mt-1 text-[18px] font-bold tabular-nums">{cur.reorder} <span className="text-[11.5px] text-ink-4">{cur.unit}</span></p></Card>
            </div>
            <h3 className="mt-6 text-[13px] font-bold text-ink">{t('inventory.items.byWarehouse')}</h3>
            <ul className="mt-2 divide-y divide-black/[.05] rounded-xl bg-soft px-3.5">
              {warehouses.filter((w) => w.active).map((w) => (
                <li key={w.id} className="flex justify-between py-2.5 text-[12.5px]"><span className="text-ink-2">{w.name}</span><span className="font-semibold tabular-nums">{qtyOf(stock, cur.id, w.id)} {cur.unit}</span></li>
              ))}
            </ul>
            <h3 className="mt-6 text-[13px] font-bold text-ink">{t('inventory.items.recent')}</h3>
            <ul className="mt-2 divide-y divide-black/[.05]">
              {curMoves.length === 0 && <li className="py-4 text-[12.5px] text-ink-4">{t('inventory.moves.empty')}</li>}
              {curMoves.map((m) => {
                const l = m.lines.find((x) => x.item === cur.id);
                const delta = { receipt: l.qty, issue: -l.qty, adjust: l.qty }[m.type];
                return (
                  <li key={m.id} className="flex justify-between gap-3 py-2.5 text-[12.5px]">
                    <span><b className="text-ink">{m.number}</b> <span className="text-ink-4">{fmtDay(m.date)} · {m.partner || m.ref}</span>{m.status === 'pending' && <span className="ml-1.5 text-amber-700">· {t('inventory.status.waiting')}</span>}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{delta === undefined ? `⇄ ${l.qty}` : `${delta > 0 ? '+' : ''}${delta}`}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-7 flex flex-wrap gap-2">
              {canEdit && <Btn variant="soft" icon={Pencil} onClick={() => openEdit(cur)}>{t('inventory.edit')}</Btn>}
              {access.can('inventory', 'items', 'delete') && deletable && (
                <Btn variant="soft" icon={Trash2} onClick={() => { act.removeItem(cur.id); setOpenId(null); }}>{t('inventory.delete')}</Btn>
              )}
            </div>
            {!deletable && <p className="mt-2 text-[11.5px] text-ink-4">{t('inventory.items.keepHistory')}</p>}
          </div>
        )}
      </Drawer>
      <ItemModal open={modal} onClose={() => setModal(false)} item={editing} />
    </div>
  );
}
