// One asset or tool: who has it, the purchase (PO, bill, vendor, warranty), the depreciation or allocation plan
// month by month, handovers and history, maintenance, linked documents, and every action on it: hand over,
// transfer, take back, place in use, maintenance, mark lost or found, dispose (approval), edit, delete, print.
import { ArrowLeft, ArrowRightLeft, Check, CornerDownLeft, FileText, MapPin, Pencil, Printer, SearchX, Trash2, Undo2, UserPlus, Warehouse, Wrench, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useApprovals, useStore as usePlatform } from '../../../platform/store';
import { Btn, Card, CardTitle, Empty, Field, Modal, PageHeader, Pill, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import { AssetEditor, DisposeModal, HandoverModal, MaintModal, ReturnModal } from '../components/Modals';
import { KindBadge, MaintPill, Person, Row, StatusPill, emptyCls, tableWrap, td, th, useDirectory, useMoney } from '../components/parts';
import { printHandover } from '../components/print';
import { CURRENT_PERIOD, accumulatedAt, addMonths, nbvAt, planEnd, schedule, warrantyLeft } from '../logic';
import { AVAILABLE, HELD, dispApprovalId, useAssetActions, useAssets, useAssetsAccess, useAssetsStore } from '../store';

function PlaceModal({ open, onClose, asset }) {
  const { t } = useI18n();
  const act = useAssetActions();
  const dir = useDirectory();
  const locations = useAssetsStore((s) => s.settings.locations || []);
  const [f, setF] = useState({});
  useEffect(() => {
    if (open && asset) setF({ location: asset.location || locations[0] || '', dept: asset.dept || '' });
  }, [open, asset]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={open} onClose={onClose} width={460} title={t('assets.asset.placeTitle')} footer={<><Btn variant="ghost" onClick={onClose}>{t('assets.cancel')}</Btn><Btn onClick={() => (act.placeInUse(asset.id, f), onClose())}>{t('assets.save')}</Btn></>}>
      <div className="space-y-3">
        <Field label={t('assets.f.location')}><select value={f.location} onChange={(e) => setF((x) => ({ ...x, location: e.target.value }))} className={inputCls} aria-label={t('assets.f.location')}>{locations.map((l) => <option key={l}>{l}</option>)}</select></Field>
        <Field label={t('assets.f.dept')}><select value={f.dept} onChange={(e) => setF((x) => ({ ...x, dept: e.target.value }))} className={inputCls} aria-label={t('assets.f.dept')}><option value="">{t('assets.none')}</option>{dir.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      </div>
    </Modal>
  );
}

function DecideDisposal({ asset }) {
  const { t } = useI18n();
  const approvals = useApprovals();
  const [note, setNote] = useState('');
  const ap = approvals.list.find((a) => a.id === dispApprovalId(asset) && a.status === 'pending');
  if (!ap || !approvals.canDecide(ap)) return null;
  return (
    <div className="mt-3 rounded-2xl bg-white p-3 shadow-chip" data-card="decide">
      <p className="text-[12.5px] font-semibold text-ink">{t('assets.asset.youDecide', { number: asset.disposal.number })}</p>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('assets.asset.decisionNote')} aria-label={t('assets.asset.decisionNote')} className={cx(inputCls, 'mt-2 h-10')} />
      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
        <Btn variant="soft" icon={X} onClick={() => approvals.decide(ap.id, 'rejected', note)}>{t('assets.decline')}</Btn>
        <Btn variant="dark" icon={Check} onClick={() => approvals.decide(ap.id, 'approved', note)}>{t('assets.approve')}</Btn>
      </div>
    </div>
  );
}

export default function Asset({ onNavigate, params, recordId }) {
  const { t } = useI18n();
  const access = useAccess();
  const { state } = usePlatform();
  const ctx = useAssetsAccess();
  const money = useMoney();
  const dir = useDirectory();
  const act = useAssetActions();
  const assets = useAssets();
  const store = useAssetsStore((s) => s);
  const id = params?.asset || recordId || store.last.asset;
  const a = assets.find((x) => x.id === id);
  const [tab, setTab] = useState(params?.tab || 'overview');
  const [modal, setModal] = useState(null); // edit | handover | return | dispose | maint | place | lost | delete
  const [note, setNote] = useState('');
  const setLast = useAssetsStore((s) => s.setLast);
  useEffect(() => {
    if (a && store.last.asset !== a.id) setLast?.('asset', a.id);
    setModal(null);
  }, [a?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!a)
    return (
      <div className="px-4 pb-10 pt-[26px] sm:px-5">
        <Empty title={t('assets.asset.notFound')} />
        <div className="text-center"><Btn variant="soft" icon={ArrowLeft} onClick={() => onNavigate('assets-register')}>{t('assets.asset.back')}</Btn></div>
      </div>
    );
  const c = store.categories.find((x) => x.id === a.category) || {};
  const posted = store.settings.postedThrough || addMonths(CURRENT_PERIOD, -1);
  const plan = schedule(a, money.cur);
  const acc = accumulatedAt(a, posted, money.cur);
  const handovers = store.handovers.filter((h) => h.assets.includes(a.id)).sort((x, y) => y.date.localeCompare(x.date) || y.number.localeCompare(x.number));
  const maint = store.maintenance.filter((m) => m.asset === a.id).sort((x, y) => y.date.localeCompare(x.date));
  const docs = store.ext.docs.filter((d) => d.assets.includes(a.id));
  const can = (r, x) => access.can('assets', r, x);
  const manage = can('assets', 'assign');
  const wl = warrantyLeft(a);
  const print = (h) => printHandover(h, { org: state.tenant.name || state.erp.org?.name || 'Vạn Vật Số', assets: store.assets, name: dir.name, title: (u) => dir.user(u)?.title, fmt: money.fmt });
  const lastHandover = handovers.find((h) => h.type !== 'return' && h.user === a.holder);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <button type="button" onClick={() => onNavigate('assets-register')} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-3 hover:text-ink"><ArrowLeft size={14} />{t('assets.asset.back')}</button>
      <PageHeader
        eyebrow={`${a.code} · ${t(`assets.kind.${a.kind}`)} · ${c.name || ''}`}
        title={a.name}
        subtitle={[a.brand, a.model, a.serial && `S/N ${a.serial}`].filter(Boolean).join(' · ') || t('assets.asset.noModel')}
        actions={
          <div className="flex flex-wrap gap-2" data-card="actions">
            {manage && AVAILABLE.includes(a.status) && <Btn icon={UserPlus} onClick={() => setModal('handover')}>{t('assets.asset.handover')}</Btn>}
            {manage && HELD(a) && a.status === 'assigned' && <Btn variant="soft" icon={ArrowRightLeft} onClick={() => setModal('handover')}>{t('assets.asset.transfer')}</Btn>}
            {manage && HELD(a) && <Btn variant="soft" icon={CornerDownLeft} onClick={() => setModal('return')}>{t('assets.asset.takeBack')}</Btn>}
            {manage && a.status === 'in_stock' && <Btn variant="soft" icon={MapPin} onClick={() => setModal('place')}>{t('assets.asset.place')}</Btn>}
            {manage && a.status === 'in_use' && <Btn variant="soft" icon={Warehouse} onClick={() => act.toStock(a.id)}>{t('assets.asset.toStock')}</Btn>}
            {can('maintenance', 'create') && !['disposed', 'pending_disposal'].includes(a.status) && <Btn variant="soft" icon={Wrench} onClick={() => setModal('maint')}>{t('assets.asset.maint')}</Btn>}
            {lastHandover && <Btn variant="soft" icon={Printer} onClick={() => print(lastHandover)}>{t('assets.asset.print')}</Btn>}
            {can('assets', 'edit') && a.status !== 'disposed' && <Btn variant="soft" icon={Pencil} onClick={() => setModal('edit')}>{t('assets.edit')}</Btn>}
          </div>
        }
      />
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-3">
              <KindBadge kind={a.kind} size={44} />
              <div className="min-w-0 flex-1 basis-[200px]">
                <div className="flex flex-wrap items-center gap-2"><StatusPill status={a.status} /><Pill tone="grey">{t(`assets.cond.${a.condition}`)}</Pill>{wl !== null && <Pill tone={wl < 0 ? 'grey' : wl <= 30 ? 'amber' : 'green'}>{wl < 0 ? t('assets.asset.warrantyOver') : t('assets.asset.warrantyLeft', { count: wl })}</Pill>}</div>
                <p className="mt-1.5 text-[12.5px] text-ink-3">{a.holder ? t('assets.asset.heldBy', { name: dir.name(a.holder), date: fmtDay(a.since || a.inServiceDate) }) : a.location ? t('assets.asset.at', { place: a.location }) : t('assets.asset.nowhere')}</p>
              </div>
              {a.holder && <div className="max-sm:hidden"><Person id={a.holder} size={32} sub={dir.user(a.holder)?.title} /></div>}
            </div>
            {a.status === 'pending_disposal' && a.disposal && (
              <div className="mt-3 rounded-2xl bg-[#fdf3dc] p-3 text-[12.5px] text-[#8a5a08]" data-card="disposal">
                <b>{a.disposal.number}</b> · {t('assets.asset.waitingDisposal', { method: t(`assets.method.${a.disposal.method}`), who: (a.disposal.approvers || []).map(dir.name).join(', ') })}
                {a.disposal.requester === ctx.me.id && <button type="button" className="ml-2 font-semibold underline" onClick={() => act.withdrawDisposal(a.id)}>{t('assets.asset.withdraw')}</button>}
              </div>
            )}
            {a.status === 'disposed' && a.disposal && (
              <div className="mt-3 rounded-2xl bg-white p-3 text-[12.5px] shadow-chip" data-card="disposed">
                <b>{a.disposal.number}</b> · {t(`assets.method.${a.disposal.method}`)} · {fmtDay(a.disposal.date)} · {t('assets.disp.nbv')} {money.fmt(a.disposal.nbv || 0)} · {a.disposal.gain >= 0 ? t('assets.disp.gain') : t('assets.disp.loss')} {money.fmt(Math.abs(a.disposal.gain || 0))}
                {a.disposal.reason && <span className="block text-ink-4">“{a.disposal.reason}”</span>}
              </div>
            )}
            <DecideDisposal asset={a} />
          </Card>
          <div className="max-w-full overflow-x-auto">
            <Segmented size="sm" value={tab} onChange={setTab} className="w-max bg-[#f1f3f2]" options={[
              { value: 'overview', label: t('assets.asset.tab.overview') },
              { value: 'plan', label: a.kind === 'tool' ? t('assets.asset.tab.allocation') : t('assets.asset.tab.depreciation') },
              { value: 'history', label: t('assets.asset.tab.history', { count: handovers.length }) },
              { value: 'maint', label: t('assets.asset.tab.maint', { count: maint.length }) },
              { value: 'docs', label: t('assets.asset.tab.docs', { count: docs.length }) },
            ]} />
          </div>
          {tab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-5">
                <CardTitle title={t('assets.asset.purchase')} />
                <div className="mt-2">
                  <Row label={t('assets.f.vendor')}>{a.vendorName || '—'}</Row>
                  <Row label={t('assets.f.po')}>{a.po ? (access.can('procurement', 'orders') ? <button type="button" className="underline" onClick={() => onNavigate('procurement-orders')}>{a.po}</button> : a.po) : '—'}</Row>
                  <Row label={t('assets.f.bill')}>{a.bill || '—'}</Row>
                  <Row label={t('assets.f.purchaseDate')}>{a.purchaseDate ? fmtDay(a.purchaseDate) : '—'}</Row>
                  <Row label={t('assets.f.inService')}>{fmtDay(a.inServiceDate)}</Row>
                  <Row label={t('assets.f.costShort')}>{money.fmt(a.cost)}</Row>
                  <Row label={t('assets.asset.account')}>{c.account}</Row>
                </div>
              </Card>
              <Card className="p-5">
                <CardTitle title={t('assets.asset.value')} />
                <div className="mt-2">
                  <Row label={a.kind === 'tool' ? t('assets.asset.allocated') : t('assets.asset.accumulated')}>{money.fmt(acc)}</Row>
                  <Row label={t('assets.disp.nbv')}>{money.fmt(a.status === 'disposed' ? 0 : nbvAt(a, posted, money.cur))}</Row>
                  <Row label={t('assets.asset.method')}>{a.kind === 'tool' ? t('assets.asset.methodTool', { count: a.plan?.months }) : t('assets.asset.methodLine', { count: a.plan?.months })}</Row>
                  <Row label={t('assets.asset.monthly')}>{money.fmt(plan[0]?.amount || 0)}</Row>
                  <Row label={t('assets.asset.planEnds')}>{planEnd(a)}</Row>
                  {a.kind === 'fixed' && <Row label={t('assets.f.residualShort')}>{money.fmt(a.plan?.residual || 0)}</Row>}
                  <Row label={t('assets.f.dept')}>{dir.dept(a.dept)?.name || '—'}</Row>
                </div>
              </Card>
              <Card className="p-5 md:col-span-2">
                <CardTitle title={t('assets.asset.warranty')} />
                <div className="mt-2 grid gap-x-6 md:grid-cols-2">
                  <Row label={t('assets.f.warrantyUntil')}>{a.warranty?.until ? fmtDay(a.warranty.until) : '—'}</Row>
                  <Row label={t('assets.f.warrantyProvider')}>{a.warranty?.provider || '—'}</Row>
                  <Row label={t('assets.asset.terms')}>{a.warranty?.terms || '—'}</Row>
                  <Row label={t('assets.f.notes')}>{a.notes || '—'}</Row>
                </div>
              </Card>
            </div>
          )}
          {tab === 'plan' && (
            <Card className="p-0">
              <div className={tableWrap}>
                <table className="w-full min-w-[520px] text-left text-[12.5px]" data-table="plan">
                  <thead><tr>{['period', 'amount', 'accumulated', 'nbv', 'state'].map((k) => <th key={k} className={cx(th, k !== 'period' && k !== 'state' && 'text-right')}>{t(`assets.plan.${k}`)}</th>)}</tr></thead>
                  <tbody>
                    {plan.map((x) => (
                      <tr key={x.period} className={cx('border-t border-black/[.05]', x.period <= posted ? 'bg-white/40 text-ink-3' : 'bg-white/80', x.period === CURRENT_PERIOD && 'font-semibold')}>
                        <td className={td}>{x.period}</td>
                        <td className={cx(td, 'text-right tabular-nums')}>{money.fmt(x.amount)}</td>
                        <td className={cx(td, 'text-right tabular-nums')}>{money.fmt(x.accumulated)}</td>
                        <td className={cx(td, 'text-right tabular-nums')}>{money.fmt(x.nbv)}</td>
                        <td className={td}>{x.period <= posted ? <Pill tone="green">{t('assets.plan.posted')}</Pill> : <Pill tone="grey">{t('assets.plan.planned')}</Pill>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {tab === 'history' && (
            <div className="space-y-4">
              <Card className="p-5">
                <CardTitle title={t('assets.asset.handovers')} subtitle={t('assets.asset.handoversSub')} />
                {handovers.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.asset.noHandovers')}</p> : (
                  <ul className="mt-2 divide-y divide-black/[.05]" data-list="handovers">
                    {handovers.map((h) => (
                      <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]" data-handover={h.number}>
                        <span className="min-w-0">
                          <b>{h.number}</b> · {t(`assets.hotype.${h.type}`)} · {fmtDay(h.date)}
                          <span className="block text-ink-4">{h.type === 'return' ? t('assets.asset.from', { name: dir.name(h.user) }) : h.type === 'transfer' ? t('assets.asset.fromTo', { from: dir.name(h.from), to: dir.name(h.user) }) : t('assets.asset.to', { name: dir.name(h.user) })}{h.note ? ` · ${h.note}` : ''}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          {h.type !== 'return' && <Pill tone={h.confirmed ? 'green' : 'amber'}>{h.confirmed ? t('assets.asset.confirmed') : t('assets.asset.unconfirmed')}</Pill>}
                          <button type="button" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" onClick={() => print(h)} aria-label={t('assets.asset.printNo', { number: h.number })}><Printer size={15} /></button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card className="p-5">
                <CardTitle title={t('assets.asset.activity')} />
                <ul className="mt-2 space-y-2 text-[12.5px]" data-list="history">
                  {(a.history || []).map((x, i) => (
                    <li key={i} className="flex gap-2"><span className="w-[92px] shrink-0 text-ink-4">{x.at}</span><span><b>{x.by ? dir.name(x.by) : t('assets.system')}</b> {t(`assets.act.${x.action}`)}{x.meta ? ` · ${x.meta}` : ''}</span></li>
                  ))}
                </ul>
              </Card>
            </div>
          )}
          {tab === 'maint' && (
            <Card className="p-5">
              <CardTitle title={t('assets.asset.maintTitle')} right={can('maintenance', 'create') && a.status !== 'disposed' && <Btn variant="soft" icon={Wrench} onClick={() => setModal('maint')}>{t('assets.asset.maint')}</Btn>} />
              {maint.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.asset.noMaint')}</p> : (
                <ul className="mt-2 divide-y divide-black/[.05]">
                  {maint.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]">
                      <button type="button" className="min-w-0 text-left" onClick={() => onNavigate('assets-maintenance', { maint: m.id })}>
                        <b>{m.number}</b> · {t(`assets.mtype.${m.type}`)} · {fmtDay(m.date)}
                        <span className="block text-ink-4">{[m.vendorName, m.note].filter(Boolean).join(' · ')}</span>
                      </button>
                      <span className="flex items-center gap-2">{m.cost > 0 && <b className="tabular-nums">{money.fmt(m.cost)}</b>}<MaintPill status={m.status} /></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {tab === 'docs' && (
            <Card className="p-5">
              <CardTitle title={t('assets.asset.docs')} subtitle={t('assets.asset.docsSub')} right={access.can('docs', 'documents', 'create') && <Btn variant="soft" icon={FileText} onClick={() => onNavigate('docs-library', { upload: Date.now() })}>{t('assets.asset.upload')}</Btn>} />
              {docs.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.asset.noDocs')}</p> : (
                <ul className="mt-2 divide-y divide-black/[.05]" data-list="docs">
                  {docs.map((d) => (
                    <li key={d.id}>
                      <button type="button" disabled={!access.can('docs', 'documents')} onClick={() => onNavigate('docs-doc', { doc: d.id })} className="flex w-full items-center gap-3 py-2.5 text-left text-[12.5px]"><FileText size={16} className="text-ink-3" /><b>{d.number}</b> {d.name}</button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
        <div className="space-y-4">
          <Card className="p-5">
            <CardTitle title={t('assets.asset.more')} />
            <div className="mt-2 flex flex-col gap-2">
              {manage && !['lost', 'disposed', 'pending_disposal'].includes(a.status) && <Btn variant="soft" icon={SearchX} onClick={() => setModal('lost')}>{t('assets.asset.markLost')}</Btn>}
              {manage && a.status === 'lost' && <Btn variant="soft" icon={Undo2} onClick={() => act.markFound(a.id)}>{t('assets.asset.markFound')}</Btn>}
              {can('disposals', 'create') && !HELD(a) && !['disposed', 'pending_disposal'].includes(a.status) && <Btn variant="soft" icon={Trash2} onClick={() => setModal('dispose')}>{t('assets.asset.dispose')}</Btn>}
              {can('assets', 'delete') && AVAILABLE.includes(a.status) && !act.locked(a) && !handovers.length && <Btn variant="soft" icon={Trash2} onClick={() => setModal('delete')}>{t('assets.delete')}</Btn>}
            </div>
            {HELD(a) && can('disposals', 'create') && <p className="mt-2 text-[11.5px] text-ink-4">{t('assets.asset.returnFirst')}</p>}
          </Card>
          {a.holder && (
            <Card className="p-5"><CardTitle title={t('assets.asset.holder')} /><div className="mt-3"><Person id={a.holder} size={36} sub={`${dir.user(a.holder)?.title || ''} · ${dir.dept(dir.user(a.holder)?.dept)?.name || ''}`} /></div>
              {dir.user(a.holder)?.status === 'suspended' && <p className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-[12px] font-semibold text-[#c83e3e]">{t('assets.asset.holderLeft')}</p>}
            </Card>
          )}
        </div>
      </Reveal>
      <AssetEditor open={modal === 'edit'} onClose={() => setModal(null)} asset={a} />
      <HandoverModal open={modal === 'handover'} onClose={() => setModal(null)} assets={[a.id]} />
      <ReturnModal open={modal === 'return'} onClose={() => setModal(null)} assets={[a.id]} />
      <DisposeModal open={modal === 'dispose'} onClose={() => setModal(null)} asset={a} />
      <MaintModal open={modal === 'maint'} onClose={() => setModal(null)} asset={a.id} />
      <PlaceModal open={modal === 'place'} onClose={() => setModal(null)} asset={a} />
      <Modal open={modal === 'lost'} onClose={() => setModal(null)} width={440} title={t('assets.asset.lostTitle', { code: a.code })} footer={<><Btn variant="ghost" onClick={() => setModal(null)}>{t('assets.cancel')}</Btn><Btn onClick={() => (act.markLost(a.id, note), setModal(null), setNote(''))}>{t('assets.asset.markLost')}</Btn></>}>
        <Field label={t('assets.f.note')}><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} aria-label={t('assets.f.note')} /></Field>
      </Modal>
      <Modal open={modal === 'delete'} onClose={() => setModal(null)} width={420} title={t('assets.asset.deleteTitle', { code: a.code })} footer={<><Btn variant="ghost" onClick={() => setModal(null)}>{t('assets.cancel')}</Btn><Btn onClick={() => { if (!act.removeAsset(a.id).error) onNavigate('assets-register'); }}>{t('assets.delete')}</Btn></>}>
        <p className="text-[13px] text-ink-3">{t('assets.asset.deleteText')}</p>
      </Modal>
    </div>
  );
}
