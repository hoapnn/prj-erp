// Purchase requests: anyone with access asks, a manager approves, a buyer turns it into a purchase order.
import { Check, ClipboardList, Pencil, Plus, ShoppingCart, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals, useMasterData, useStore as usePlatform } from '../../../platform/store';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import RequestModal from '../components/RequestModal';
import { PR_STATUS, useProc, useProcActions, useRequests } from '../store';

export default function Requests({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const approvals = useApprovals();
  const { dispatch } = usePlatform();
  const act = useProcActions();
  const requests = useRequests();
  const orders = useProc((s) => s.orders);
  const [status, setStatus] = useState('all');
  const [modal, setModal] = useState(null); // { request?, restock? }
  const [focus, setFocus] = useState(params?.request || null);
  useEffect(() => {
    if (params?.request) setFocus(params.request);
    if (params?.restock && access.can('procurement', 'requests', 'create')) setModal({ restock: params.restock });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const can = (r, a) => access.can('procurement', r, a);
  const counts = Object.fromEntries(Object.keys(PR_STATUS).map((k) => [k, requests.filter((r) => r.status === k).length]));
  const shown = requests.filter((r) => status === 'all' || r.status === status).sort((a, b) => b.number.localeCompare(a.number));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('procurement.name')}
        title={t('procurement.requests.title')}
        subtitle={t('procurement.requests.subtitle', { count: requests.length })}
        actions={can('requests', 'create') && <Btn icon={Plus} onClick={() => setModal({})}>{t('procurement.newRequest')}</Btn>}
      />
      <Reveal className="mt-5">
        <div className="max-w-full overflow-x-auto"><Segmented size="sm" value={status} onChange={setStatus} className="w-max bg-[#f1f3f2]" options={[{ value: 'all', label: t('procurement.all') }, ...Object.entries(PR_STATUS).filter(([k]) => counts[k]).map(([k, [label]]) => ({ value: k, label: `${t(label)} ${counts[k]}` }))]} /></div>
      </Reveal>
      <Reveal i={1} className="mt-4 space-y-2">
        {shown.length === 0 && <Empty icon={ClipboardList} title={t('procurement.requests.empty')} text={t('procurement.requests.emptyText')} />}
        {shown.map((r) => {
          const ap = approvals.list.find((a) => a.id === `ap-proc-${r.id}` && a.status === 'pending');
          const decide = r.status === 'pending' && ap && approvals.canDecide(ap);
          const mine = r.requester === access.me.id;
          const est = r.lines.reduce((s, l) => s + l.qty * l.price, 0);
          const po = r.po && orders.find((o) => o.id === r.po);
          return (
            <Card key={r.id} className={cx('p-3.5', focus === r.id && 'ring-2 ring-brand-300')}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-request={r.number}>
                <div className="min-w-[220px] flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-ink">
                    {r.number} · {r.title} <Pill tone={PR_STATUS[r.status][1]}>{t(PR_STATUS[r.status][0])}</Pill>
                    {r.source === 'reorder' && <Pill tone="grey">{t('procurement.requests.reorder')}</Pill>}
                  </p>
                  <p className="mt-0.5 text-[12px] text-ink-3">
                    {personById(r.requester)?.name || r.requester} · {t('procurement.requests.neededBy', { date: fmtDay(r.neededBy) })} · {t('procurement.requests.estimate', { amount: fmtMoney(est, md.business.currency) })}
                    {po ? ` · ${po.number}` : ''}
                  </p>
                  <p className="mt-1 text-[11.5px] text-ink-4">{r.lines.map((l) => `${l.name} × ${l.qty}`).join(' · ')}</p>
                  {r.note && <p className="mt-1 text-[11.5px] italic text-ink-4">{r.note}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {decide && (
                    <>
                      <Btn variant="soft" icon={X} onClick={() => approvals.decide(ap.id, 'rejected', '')}>{t('procurement.reject')}</Btn>
                      <Btn icon={Check} onClick={() => approvals.decide(ap.id, 'approved', '')}>{t('procurement.approve')}</Btn>
                    </>
                  )}
                  {r.status === 'draft' && mine && <Btn variant="soft" icon={Pencil} onClick={() => setModal({ request: r })}>{t('procurement.edit')}</Btn>}
                  {r.status === 'pending' && mine && <Btn variant="ghost" icon={Undo2} onClick={() => act.withdrawRequest(r.id, (id) => dispatch({ type: 'approval/withdraw', id }))}>{t('procurement.requests.withdraw')}</Btn>}
                  {r.status === 'approved' && can('orders', 'create') && <Btn icon={ShoppingCart} onClick={() => onNavigate('procurement-orders', { fromRequest: r.id, at: Date.now() })}>{t('procurement.requests.toPo')}</Btn>}
                  {po && <Btn variant="soft" onClick={() => onNavigate('procurement-orders', { order: po.id })}>{po.number}</Btn>}
                </div>
              </div>
            </Card>
          );
        })}
      </Reveal>
      <RequestModal open={!!modal} onClose={() => setModal(null)} request={modal?.request} restock={modal?.restock} onSaved={(r) => setFocus(r.id)} />
    </div>
  );
}
