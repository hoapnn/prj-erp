import { motion } from 'framer-motion';
import { CalendarDays, GripVertical, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import DealDrawer from '../components/DealDrawer';
import QuoteEditor from '../components/QuoteEditor';
import { givenName, useCrm } from '../components/Modals';
import { Avatar, Btn, PageHeader, Reveal, Segmented, cx } from '../../../ui/ui';
import { STAGES, STAGE_META, repById, useMetrics, useStore, useUi } from '../store';
import { dayDiff, fmtK, fmtShort } from '../../../platform/format';

const DOT = { lead: 'bg-[#c3cac6]', qualified: 'bg-brand-300', proposal: 'bg-brand-400', negotiation: 'bg-brand-600', won: 'bg-brand-800' };

function DealCard({ d, contact, onDragStart, onMove, onOpen, dragging, canEdit, meId, denyEdit }) {
  const rep = repById(d.owner);
  const dd = dayDiff(d.close);
  const won = d.stage === 'won';
  return (
    <motion.div
      layout
      layoutId={d.id}
      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
      draggable={canEdit}
      onDragStart={canEdit ? (e) => onDragStart(e, d.id) : undefined}
      onClick={() => onOpen(d.id)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && (e.preventDefault(), onOpen(d.id))}
      role="button"
      tabIndex={0}
      aria-label={`Open ${d.company} · ${d.name}`}
      className={cx('group cursor-pointer rounded-2xl bg-white p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-400 shadow-[0_1px_2px_rgba(16,24,20,.05),0_6px_16px_-10px_rgba(16,24,20,.2)] ring-1 ring-black/[.035]', canEdit && 'cursor-grab active:cursor-grabbing', dragging && 'opacity-40')}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11.5px] font-semibold text-ink-4">{d.company}</p>
          <p className="mt-0.5 text-[13px] font-semibold leading-snug text-ink">{d.name}</p>
        </div>
        {canEdit && <GripVertical size={14} className="mt-0.5 shrink-0 text-ink-4 opacity-0 transition group-hover:opacity-100" />}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[15px] font-bold tracking-[-0.02em] text-ink tabular-nums">{fmtK(d.value, 1)}</span>
        <span className={cx('flex items-center gap-1 text-[11px] font-semibold', won ? 'text-brand-700' : dd < 0 ? 'text-[#d64545]' : dd <= 7 ? 'text-[#d9822b]' : 'text-ink-4')}>
          <CalendarDays size={11} strokeWidth={2.4} />
          {won ? `Won ${fmtShort(d.close)}` : fmtShort(d.close)}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/[.05] pt-2.5">
        <span className="flex min-w-0 items-center gap-2 text-[11.5px] text-ink-3">
          <Avatar name={rep.name} size={20} me={rep.id === meId} />
          <span className="truncate">{contact?.name}</span>
        </span>
        <select
          value={d.stage}
          onChange={(e) => canEdit && onMove(d.id, e.target.value)}
          onClick={(e) => e.stopPropagation()}
          disabled={!canEdit}
          title={canEdit ? undefined : denyEdit}
          aria-label={`Move ${d.company} deal`}
          className="h-7 w-[112px] shrink-0 rounded-lg bg-soft px-1.5 text-[11px] font-semibold text-ink-2 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_META[s].label}
            </option>
          ))}
        </select>
      </div>
    </motion.div>
  );
}

export default function Deals({ onNavigate, params }) {
  const { state, dispatch } = useStore();
  const { toast, openModal } = useUi();
  const { me, can, deny, reps, byPerson } = useCrm();
  const m = useMetrics();
  const canCreate = can('deals', 'create');
  const canEdit = can('deals', 'edit');
  const [owner, setOwner] = useState('all');
  // filter chips: everyone who owns a deal in this user's view (ERP people, incl. owners no longer active), me first
  const ownerOptions = useMemo(() => {
    const ids = [...new Set(state.deals.map((d) => d.owner).filter(Boolean))].sort(byPerson);
    return ids.map((id) => reps.find((r) => r.id === id) || repById(id));
  }, [state.deals, reps, byPerson]);
  const [dragId, setDragId] = useState(null);
  const [openId, setOpenId] = useState(params?.deal || null);
  const [quoteEdit, setQuoteEdit] = useState(params?.quote ? { id: params.quote } : null); // { id } existing, { id: null } new
  useEffect(() => {
    if (params?.deal) setOpenId(params.deal);
    if (params?.quote) setQuoteEdit({ id: params.quote });
  }, [params]);
  const openDeal = state.deals.find((d) => d.id === openId) || null;
  const editingQuote = quoteEdit?.id ? state.quotes.find((q) => q.id === quoteEdit.id) : null;
  const [over, setOver] = useState(null);

  const visible = state.deals.filter((d) => (owner === 'all' || d.owner === owner) && (d.stage !== 'won' || d.close >= '2026-10-01'));

  const move = (id, stage) => {
    const d = state.deals.find((x) => x.id === id);
    if (!d || d.stage === stage || !canEdit) return;
    const from = d.stage;
    dispatch({ type: 'deal/move', id, stage });
    toast(`${d.company} → ${STAGE_META[stage].label}`, { action: { label: 'Undo', run: () => dispatch({ type: 'deal/move', id, stage: from }) } });
    if (stage === 'won') dispatch({ type: 'notif/add', n: { title: `You moved ${d.company} to Won · ${fmtK(d.value, 1)}`, kind: 'won' } });
  };

  const onDragStart = (e, id) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  return (
    <div className="flex min-h-full flex-col px-4 pb-6 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow="Pipeline"
        title="Deals"
        subtitle={`${m.open.length} open deal${m.open.length === 1 ? '' : 's'} worth ${fmtK(m.openPipeline)}.${canEdit ? ' Drag a card to move it between stages.' : ''}`}
        actions={
          (ownerOptions.length > 1 || canCreate) && (
            <>
              {ownerOptions.length > 1 && (
                <Segmented
                  size="sm"
                  value={owner}
                  onChange={setOwner}
                  className="hidden bg-[#f1f3f2] md:inline-flex"
                  options={[{ value: 'all', label: 'Everyone' }, ...ownerOptions.map((r) => ({ value: r.id, label: givenName(r.name) }))]}
                />
              )}
              {canCreate && (
                <Btn icon={Plus} onClick={() => openModal('deal')}>
                  New deal
                </Btn>
              )}
            </>
          )
        }
      />

      <Reveal i={1} className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          ['Open pipeline', fmtK(m.openPipeline)],
          ['Commit', fmtK(m.commit)],
          ['Won this quarter', fmtK(m.revenueWon, 1)],
          ['Closing in 7 days', `${m.closingSoon.length} · ${fmtK(m.closingSoonValue)}`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-soft px-4 py-3 ring-1 ring-black/[.035]">
            <p className="text-[11.5px] font-medium text-ink-4">{l}</p>
            <p className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] text-ink tabular-nums">{v}</p>
          </div>
        ))}
      </Reveal>

      <Reveal i={2} className="scroll-x -mx-4 mt-4 flex-1 overflow-x-auto px-4 pb-2 sm:-mx-5 sm:px-5">
        <div className="grid min-w-[1080px] grid-cols-5 gap-3">
          {STAGES.map((s) => {
            const cards = visible.filter((d) => d.stage === s).sort((a, b) => a.close.localeCompare(b.close));
            const total = cards.reduce((x, d) => x + d.value, 0);
            return (
              <div
                key={s}
                onDragOver={(e) => {
                  if (!canEdit) return;
                  e.preventDefault();
                  setOver(s);
                }}
                onDragLeave={(e) => {
                  // ignore leave events fired when moving over the column's own cards
                  if (e.currentTarget.contains(e.relatedTarget)) return;
                  setOver((o) => (o === s ? null : o));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || dragId;
                  if (id && state.deals.some((d) => d.id === id)) move(id, s);
                  setDragId(null);
                  setOver(null);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOver(null);
                }}
                className={cx('flex min-h-[420px] flex-col rounded-[20px] p-2 transition-colors', over === s ? 'bg-brand-50 ring-2 ring-brand-300' : 'bg-soft ring-1 ring-black/[.035]')}
              >
                <div className="flex items-center justify-between px-2 pb-2.5 pt-1.5">
                  <span className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
                    <span className={cx('h-2 w-2 rounded-full', DOT[s])} />
                    {STAGE_META[s].label}
                    <span className="font-semibold text-ink-4">{cards.length}</span>
                  </span>
                  <span className="text-[12px] font-bold tabular-nums text-ink-3">{fmtK(total)}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2">
                  {cards.map((d) => (
                    <DealCard key={d.id} d={d} contact={d.contact ? m.contactById[d.contact] : null} onDragStart={onDragStart} onMove={move} onOpen={setOpenId} dragging={dragId === d.id} canEdit={canEdit} meId={me.id} denyEdit={deny('deals', 'edit')} />
                  ))}
                  {cards.length === 0 && (
                    <p className="rounded-2xl border border-dashed border-black/[.08] px-3 py-6 text-center text-[11.5px] font-medium text-ink-4">
                      {owner === 'all' ? `No ${STAGE_META[s].label.toLowerCase()} deals` : `No ${STAGE_META[s].label.toLowerCase()} deals for ${givenName(repById(owner))}`}
                    </p>
                  )}
                  {canCreate && (
                    <button onClick={() => openModal('deal', { stage: s })} className="mt-auto flex h-9 items-center justify-center gap-1.5 rounded-xl text-[12px] font-semibold text-ink-4 transition hover:bg-white hover:text-brand-700">
                      <Plus size={13} /> Add deal
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Reveal>
      <DealDrawer deal={openDeal} onClose={() => setOpenId(null)} onNavigate={onNavigate} onQuote={(q) => setQuoteEdit({ id: q?.id || null })} />
      <QuoteEditor open={!!quoteEdit && !!openDeal} onClose={() => setQuoteEdit(null)} deal={openDeal} quote={editingQuote} />
    </div>
  );
}
