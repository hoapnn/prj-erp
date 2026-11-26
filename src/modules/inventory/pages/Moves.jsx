// Stock documents: receipts, issues, transfers and count adjustments. Each one is posted and cannot be edited.
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../../ui/ui';
import MoveModal from '../components/MoveModal';
import { useInv } from '../store';

const TONE = { posted: 'green', pending: 'amber', rejected: 'red' };
const TYPE_TONE = { receipt: 'green', issue: 'amber', transfer: 'grey', adjust: 'red' };

export default function Moves({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const moves = useInv((s) => s.moves);
  const items = useInv((s) => s.items);
  const warehouses = useInv((s) => s.warehouses);
  const [type, setType] = useState('all');
  const [modal, setModal] = useState(null);
  useEffect(() => {
    if (params?.create && access.can('inventory', 'stock', 'create')) setModal(params.type || 'receipt');
  }, [params?.create]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = moves.filter((m) => type === 'all' || m.type === type);
  const whName = (id) => warehouses.find((w) => w.id === id)?.name || id;
  const itemName = (id) => items.find((i) => i.id === id)?.name || id;
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('inventory.name')}
        title={t('inventory.moves.title')}
        subtitle={t('inventory.moves.subtitle', { count: moves.length })}
        actions={access.can('inventory', 'stock', 'create') && <Btn icon={Plus} onClick={() => setModal('receipt')}>{t('inventory.newDocument')}</Btn>}
      />
      <Reveal className="mt-5">
        <Segmented
          size="sm"
          value={type}
          onChange={setType}
          className="bg-[#f1f3f2]"
          options={[{ value: 'all', label: t('inventory.employees.all') }, ...['receipt', 'issue', 'transfer', 'adjust'].map((v) => ({ value: v, label: t(`inventory.type.${v}`) }))]}
        />
      </Reveal>
      <Reveal i={1} className="mt-4 space-y-2">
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
              </div>
            </Card>
          );
        })}
      </Reveal>
      <MoveModal open={!!modal} onClose={() => setModal(null)} initialType={modal || 'receipt'} />
    </div>
  );
}
