// Stock documents: receipts, issues, transfers and count adjustments. Each one is posted and cannot be edited.
import { Plus, Printer, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData, useStore as usePlatform } from '../../../platform/store';
import { printHtml } from '../../../ui/print';
import { docHtml } from '../../../ui/printKit';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../../ui/ui';
import MoveModal from '../components/MoveModal';
import '../messages.more';
import { useInv } from '../store';

/** The printable voucher of one stock document */
export function stockVoucher({ m, items, warehouses, org, currency, t }) {
  const wh = (id) => warehouses.find((w) => w.id === id)?.name || id || '';
  const it = (id) => items.find((i) => i.id === id) || {};
  const total = m.lines.reduce((s, l) => s + l.qty * l.cost, 0);
  const place = m.type === 'transfer'
    ? [{ label: t('inventory.voucher.from'), lines: [wh(m.from)] }, { label: t('inventory.voucher.to'), lines: [wh(m.to)] }]
    : [{ label: t('inventory.voucher.warehouse'), lines: [wh(m.warehouse)] }];
  return docHtml({
    title: t(`inventory.voucher.title.${m.type}`), number: m.number, date: fmtDay(m.date),
    org: { name: org?.name, sub: org?.domain },
    parties: [...place, ...(m.partner || m.ref ? [{ label: t('inventory.voucher.partner'), lines: [m.partner, m.ref ? `${t('inventory.voucher.ref')}: ${m.ref}` : ''] }] : [])],
    columns: [{ label: '#' }, { label: t('inventory.voucher.code') }, { label: t('inventory.voucher.item') }, { label: t('inventory.voucher.unit') }, { label: t('inventory.voucher.qty'), right: true }, { label: t('inventory.voucher.cost'), right: true }, { label: t('inventory.voucher.amount'), right: true }],
    rows: m.lines.map((l, i) => [String(i + 1), it(l.item).code || '', it(l.item).name || l.item, it(l.item).unit || '', String(l.qty), fmtMoney(l.cost, currency), fmtMoney(l.qty * l.cost, currency)]),
    totals: [{ label: t('inventory.voucher.total'), value: fmtMoney(total, currency), grand: true }],
    notes: m.note,
    signatures: [t('inventory.voucher.preparedBy'), t('inventory.voucher.keeper'), t('inventory.voucher.receiver'), t('inventory.voucher.accountant')],
  });
}

const TONE = { posted: 'green', pending: 'amber', rejected: 'red' };
const TYPE_TONE = { receipt: 'green', issue: 'amber', transfer: 'grey', adjust: 'red' };

export default function Moves({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const moves = useInv((s) => s.moves);
  const items = useInv((s) => s.items);
  const warehouses = useInv((s) => s.warehouses);
  const { state } = usePlatform();
  const [type, setType] = useState('all');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  useEffect(() => {
    if (params?.create && access.can('inventory', 'stock', 'create')) setModal(params.type || 'receipt');
  }, [params?.create]); // eslint-disable-line react-hooks/exhaustive-deps
  const whName = (id) => warehouses.find((w) => w.id === id)?.name || id;
  const itemName = (id) => items.find((i) => i.id === id)?.name || id;
  const needle = stripAccents(q.trim().toLowerCase());
  const shown = moves
    .filter((m) => type === 'all' || m.type === type)
    .filter((m) => !needle || stripAccents(`${m.number} ${m.partner || ''} ${m.ref || ''} ${m.lines.map((l) => itemName(l.item)).join(' ')}`.toLowerCase()).includes(needle))
    .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  const canExport = access.can('inventory', 'reports', 'export');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('inventory.name')}
        title={t('inventory.moves.title')}
        subtitle={t('inventory.moves.subtitle', { count: moves.length })}
        actions={access.can('inventory', 'stock', 'create') && <Btn icon={Plus} onClick={() => setModal('receipt')}>{t('inventory.newDocument')}</Btn>}
      />
      <Reveal className="mt-5 flex flex-wrap items-center gap-3">
        <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[13px] shadow-soft sm:max-w-[320px]">
          <Search size={14} className="text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('inventory.movesTools.search')} aria-label={t('inventory.movesTools.search')} className="w-full bg-transparent outline-none placeholder:text-ink-4" />
        </label>
        {canExport && <ExportBtn filename="stock-documents.csv" rows={shown} columns={[{ label: t('inventory.movesTools.number'), get: (m) => m.number }, { label: t('inventory.movesTools.type'), get: (m) => t(`inventory.type.${m.type}`) }, { label: t('inventory.movesTools.date'), get: (m) => m.date }, { label: t('inventory.movesTools.warehouse'), get: (m) => (m.type === 'transfer' ? `${whName(m.from)} → ${whName(m.to)}` : whName(m.warehouse)) }, { label: t('inventory.voucher.partner'), get: (m) => m.partner || '' }, { label: t('inventory.movesTools.status'), get: (m) => t(`inventory.status.${m.status}`) }, { label: t('inventory.movesTools.lines'), get: (m) => m.lines.length }, { label: t('inventory.movesTools.value'), get: (m) => m.lines.reduce((s, l) => s + l.qty * l.cost, 0) }]} />}
      </Reveal>
      <Reveal i={1} className="mt-3">
        <Segmented
          size="sm"
          value={type}
          onChange={setType}
          className="bg-[#f1f3f2]"
          options={[{ value: 'all', label: t('inventory.employees.all') }, ...['receipt', 'issue', 'transfer', 'adjust'].map((v) => ({ value: v, label: t(`inventory.type.${v}`) }))]}
        />
      </Reveal>
      <Reveal i={2} className="mt-4 space-y-2">
        {shown.length === 0 && <Empty icon={Plus} title={t('inventory.moves.empty')} text="" />}
        {shown.map((m) => {
          const value = m.lines.reduce((s, l) => s + l.qty * l.cost, 0);
          return (
            <Card key={m.id} className="p-3.5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-[200px] flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-ink">
                    {m.number} <Pill tone={TYPE_TONE[m.type]}>{t(`inventory.type.${m.type}`)}</Pill>
                  </p>
                  <p className="mt-0.5 text-[12px] text-ink-3">
                    {fmtDay(m.date)} · {m.type === 'transfer' ? `${whName(m.from)} → ${whName(m.to)}` : whName(m.warehouse)}
                    {m.partner ? ` · ${m.partner}` : ''}{m.ref && m.type !== 'adjust' ? ` · ${m.ref}` : ''}
                  </p>
                  <p className="mt-1 text-[11.5px] text-ink-4">
                    {m.lines.slice(0, 3).map((l) => `${itemName(l.item)} ${m.type === 'adjust' && l.qty > 0 ? '+' : ''}${l.qty}`).join(' · ')}
                    {m.lines.length > 3 ? ` · +${m.lines.length - 3}` : ''}
                  </p>
                </div>
                {m.type === 'receipt' && value > 0 && <p className="text-[12.5px] font-semibold tabular-nums text-ink">{fmtMoney(value, md.business.currency)}</p>}
                <Pill tone={TONE[m.status]}>{t(`inventory.status.${m.status}`)}</Pill>
                <Btn variant="soft" icon={Printer} aria-label={`${t('inventory.voucher.print')} ${m.number}`} title={t('inventory.voucher.print')} onClick={() => printHtml(stockVoucher({ m, items, warehouses, org: state.erp.org, currency: md.business.currency, t }))} />
              </div>
            </Card>
          );
        })}
      </Reveal>
      <MoveModal open={!!modal} onClose={() => setModal(null)} initialType={modal || 'receipt'} />
    </div>
  );
}
