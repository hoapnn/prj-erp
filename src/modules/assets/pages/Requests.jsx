// Employee requests for assets, tools and seats: waiting for my decision (approve / decline through the platform
// approvals), approved and waiting to be handed out (asset managers fulfil them from stock or with a seat), mine
// and all of them.
import { Check, Inbox, PackageCheck, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useApprovals } from '../../../platform/store';
import { Btn, Card, Empty, PageHeader, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import { FulfilModal, RequestModal } from '../components/Modals';
import { KindBadge, Person, ReqPill, useDirectory } from '../components/parts';
import { reqApprovalId, useAssetActions, useAssetsAccess, useRequests } from '../store';

function Decide({ r }) {
  const { t } = useI18n();
  const approvals = useApprovals();
  const [note, setNote] = useState('');
  const ap = approvals.list.find((a) => a.id === reqApprovalId(r) && a.status === 'pending');
  if (!ap || !approvals.canDecide(ap)) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('assets.asset.decisionNote')} aria-label={t('assets.asset.decisionNote')} className={cx(inputCls, 'h-9 min-w-[160px] flex-1')} />
      <Btn variant="soft" icon={X} onClick={() => approvals.decide(ap.id, 'rejected', note)}>{t('assets.decline')}</Btn>
      <Btn variant="dark" icon={Check} onClick={() => approvals.decide(ap.id, 'approved', note)}>{t('assets.approve')}</Btn>
    </div>
  );
}

export default function Requests({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const ctx = useAssetsAccess();
  const approvals = useApprovals();
  const dir = useDirectory();
  const act = useAssetActions();
  const requests = useRequests();
  const waitingIds = new Set(approvals.waiting.filter((a) => a.module === 'assets').map((a) => a.payload?.requestId).filter(Boolean));
  const [tab, setTab] = useState(params?.tab || (waitingIds.size ? 'decide' : ctx.manage && requests.some((r) => r.status === 'approved') ? 'fulfil' : 'mine'));
  const [create, setCreate] = useState(false);
  const [fulfil, setFulfil] = useState(null);
  useEffect(() => {
    if (params?.create && access.can('assets', 'requests', 'create')) setCreate(true);
    if (params?.tab) setTab(params.tab);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const lists = {
    decide: requests.filter((r) => waitingIds.has(r.id)),
    fulfil: requests.filter((r) => r.status === 'approved'),
    mine: requests.filter((r) => r.requester === ctx.me.id),
    all: requests,
  };
  const shown = [...lists[tab]].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number.localeCompare(a.number));
  const tabs = [
    { value: 'decide', label: t('assets.reqs.decide', { count: lists.decide.length }) },
    ...(ctx.manage ? [{ value: 'fulfil', label: t('assets.reqs.fulfil', { count: lists.fulfil.length }) }] : []),
    { value: 'mine', label: t('assets.reqs.mine') },
    ...(ctx.scope !== 'own' || ctx.manage ? [{ value: 'all', label: t('assets.all') }] : []),
  ];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('assets.name')} title={t('assets.reqs.title')} subtitle={t('assets.reqs.subtitle')} actions={access.can('assets', 'requests', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('assets.newRequest')}</Btn>} />
      <Reveal i={1} className="mt-5 max-w-full overflow-x-auto"><Segmented size="sm" value={tab} onChange={setTab} className="w-max bg-[#f1f3f2]" options={tabs} /></Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={Inbox} title={t('assets.reqs.empty')} />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2" data-list="requests">
            {shown.map((r) => (
              <li key={r.id}>
                <Card className={cx('p-4', params?.request === r.id && 'ring-2 ring-brand-300')} data-request={r.number}>
                  <div className="flex items-start gap-3">
                    <KindBadge kind={r.kind} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2"><b className="min-w-0 text-[13.5px] text-ink">{r.item}</b><ReqPill status={r.status} /></div>
                      <p className="mt-0.5 text-[11.5px] text-ink-4">{r.number} · {fmtDay(r.createdAt)}{r.neededBy ? ` · ${t('assets.reqs.neededBy', { date: fmtDay(r.neededBy) })}` : ''}</p>
                      {r.reason && <p className="mt-1.5 text-[12.5px] text-ink-3">“{r.reason}”</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                        <Person id={r.requester} size={20} />
                        <span className="text-ink-4">{r.status === 'pending' ? t('assets.reqs.waitingFor', { who: (r.approvers || []).map(dir.name).join(', ') }) : r.decidedBy ? t('assets.reqs.decidedBy', { who: dir.name(r.decidedBy) }) : ''}</span>
                      </div>
                      {r.note && <p className="mt-1 text-[12px] text-ink-3">{t('assets.reqs.note', { note: r.note })}</p>}
                      {r.fulfilled && <p className="mt-1 text-[12px] text-ink-3">{t('assets.reqs.fulfilledWith', { what: r.fulfilled.handover || t('assets.reqs.aSeat'), date: fmtDay(r.fulfilled.at) })}</p>}
                      <Decide r={r} />
                      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                        {ctx.manage && r.status === 'approved' && <Btn variant="dark" icon={PackageCheck} onClick={() => setFulfil(r)}>{t('assets.reqs.handOut')}</Btn>}
                        {r.requester === ctx.me.id && ['pending', 'approved'].includes(r.status) && <Btn variant="soft" icon={X} onClick={() => act.cancelRequest(r.id)}>{t('assets.reqs.cancel')}</Btn>}
                      </div>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Reveal>
      <RequestModal open={create} onClose={() => setCreate(false)} />
      <FulfilModal open={!!fulfil} onClose={() => setFulfil(null)} request={fulfil} />
    </div>
  );
}
