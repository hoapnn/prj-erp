// Purchase orders: list by status, the order panel, the editor, receiving and billing.
import { Plus, Search, Settings2, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Empty, Field, Modal, PageHeader, Pill, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import BillModal from '../components/BillModal';
import PoDrawer from '../components/PoDrawer';
import PoEditor from '../components/PoEditor';
import ReceiveModal from '../components/ReceiveModal';
import '../messages.more';
import { PO_STATUS, isLate, poState, poTotals, useProc, useProcActions } from '../store';

function SettingsModal({ open, onClose }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useProcActions();
  const limit = useProc((s) => s.settings.approvalLimit);
  const [v, setV] = useState('');
  useEffect(() => {
    if (open) setV(String(limit));
  }, [open, limit]);
  return (
    <Modal open={open} onClose={onClose} title={t('procurement.settings.title')} footer={<Btn onClick={() => (act.setLimit(v), onClose())}>{t('procurement.save')}</Btn>}>
      <Field label={t('procurement.settings.limit', { currency: md.business.currency })} hint={t('procurement.settings.limitHint')}>
        <input type="number" min="0" value={v} onChange={(e) => setV(e.target.value)} className={inputCls} aria-label={t('procurement.settings.limit', { currency: md.business.currency })} />
      </Field>
    </Modal>
  );
}

export default function Orders({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const orders = useProc((s) => s.orders);
  const requests = useProc((s) => s.requests);
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(params?.order || null);
  const [edit, setEdit] = useState(null); // { order } | { request } | {}
  const [receive, setReceive] = useState(false);
  const [bill, setBill] = useState(false);
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    if (params?.order) setOpenId(params.order);
    if (params?.create && access.can('procurement', 'orders', 'create')) setEdit({});
    if (params?.fromRequest) {
      const r = requests.find((x) => x.id === params.fromRequest);
      if (r) setEdit({ request: r });
    }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = stripAccents(q.trim().toLowerCase());
  const withState = orders.map((o) => ({ ...o, state: poState(o) }));
  const shown = withState.filter((o) => (status === 'all' || o.state === status) && (!s || stripAccents(`${o.number} ${o.vendorName}`.toLowerCase()).includes(s))).sort((a, b) => b.orderDate.localeCompare(a.orderDate) || b.number.localeCompare(a.number));
  const open = orders.find((o) => o.id === openId) || null;
  const counts = Object.fromEntries(Object.keys(PO_STATUS).map((k) => [k, withState.filter((o) => o.state === k).length]));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('procurement.name')}
        title={t('procurement.orders.title')}
        subtitle={t('procurement.orders.subtitle', { count: orders.length })}
        actions={
          <>
            {access.can('procurement', 'settings', 'manage') && <Btn variant="soft" icon={Settings2} onClick={() => setSettings(true)}>{t('procurement.orders.settings')}</Btn>}
            {access.can('procurement', 'orders', 'create') && <Btn icon={Plus} onClick={() => setEdit({})}>{t('procurement.newOrder')}</Btn>}
          </>
        }
      />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto"><Segmented size="sm" value={status} onChange={setStatus} className="w-max bg-[#f1f3f2]" options={[{ value: 'all', label: t('procurement.all') }, ...Object.entries(PO_STATUS).filter(([k]) => counts[k]).map(([k, [label]]) => ({ value: k, label: `${t(label)} ${counts[k]}` }))]} /></div>
        {access.can('procurement', 'reports', 'export') && <ExportBtn filename="purchase-orders.csv" rows={shown} columns={[{ label: t('procurement.orders.col.number'), get: (o) => o.number }, { label: t('procurement.orders.col.vendor'), get: (o) => o.vendorName }, { label: t('procurement.orders.col.date'), get: (o) => o.orderDate }, { label: t('procurement.orders.col.expected'), get: (o) => o.expectedDate || '' }, { label: t('procurement.orders.col.status'), get: (o) => t(PO_STATUS[o.state][0]) }, { label: t('rk.col.currency'), get: (o) => o.currency }, { label: t('procurement.orders.col.total'), get: (o) => poTotals(o).total }, { label: t('procurement.orders.col.buyer'), get: (o) => personById(o.buyer)?.name || '' }]} />}
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('procurement.search')} aria-label={t('procurement.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={ShoppingCart} title={t('procurement.orders.empty')} text={t('procurement.orders.emptyText')} />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'vendor', 'date', 'expected', 'status'].map((k) => <th key={k} className="px-4 py-3">{t(`procurement.orders.col.${k}`)}</th>)}
                  <th className="px-4 py-3 text-right">{t('procurement.orders.col.total')}</th>
                  <th className="px-4 py-3">{t('procurement.orders.col.buyer')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => (
                  <tr key={o.id} onClick={() => setOpenId(o.id)} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                    <td className="px-4 py-2.5 font-semibold text-ink">{o.number}</td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{o.vendorName}</td>
                    <td className="px-4 py-2.5 text-ink-3">{fmtDay(o.orderDate)}</td>
                    <td className={cx('px-4 py-2.5', isLate(o) ? 'font-semibold text-[#d64545]' : 'text-ink-3')}>{fmtDay(o.expectedDate)}</td>
                    <td className="px-4 py-2.5"><Pill tone={PO_STATUS[o.state][1]}>{t(PO_STATUS[o.state][0])}</Pill></td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fmtMoney(poTotals(o).total, o.currency)}</td>
                    <td className="px-4 py-2.5 text-ink-3">{personById(o.buyer)?.name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      <PoDrawer order={open} onClose={() => setOpenId(null)} onEdit={() => setEdit({ order: open })} onReceive={() => setReceive(true)} onBill={() => setBill(true)} onNavigate={onNavigate} />
      <PoEditor open={!!edit} onClose={() => setEdit(null)} order={edit?.order} request={edit?.request} onCreated={(o) => setOpenId(o.id)} />
      <ReceiveModal open={receive && !!open} order={open} onClose={() => setReceive(false)} />
      <BillModal open={bill && !!open} order={open} onClose={() => setBill(false)} />
      <SettingsModal open={settings} onClose={() => setSettings(false)} />
    </div>
  );
}
