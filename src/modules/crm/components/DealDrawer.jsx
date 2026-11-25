// Deal panel: the deal's facts, its company in the ERP partner directory, quotes, and actions other modules add.
import { Building2, CalendarDays, ChevronRight, FileText, Plus } from 'lucide-react';
import { dayDiff, fmtDay, fmtK, fmtMoney } from '../../../platform/format';
import { slotItems } from '../../../platform/registry';
import { useMasterData } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { Avatar, Btn, Pill, cx } from '../../../ui/ui';
import { STAGE_META, repById, useStore } from '../store';
import { useCrm } from './Modals';
import { CustomFieldsForm } from './CustomFields';
import { QUOTE_STATUS } from './QuoteEditor';

export default function DealDrawer({ deal, onClose, onNavigate, onQuote }) {
  const { state, dispatch } = useStore();
  const { can } = useCrm();
  const md = useMasterData();
  if (!deal) return <Drawer open={false} onClose={onClose} />;
  const contact = state.contacts.find((c) => c.id === deal.contact);
  const partner = md.partnerByName(deal.company);
  const quotes = state.quotes.filter((q) => q.deal === deal.id);
  const owner = repById(deal.owner);
  const dd = dayDiff(deal.close);
  const actions = slotItems('crm.deal.actions');
  return (
    <Drawer open={!!deal} onClose={onClose} width={460} label={`${deal.company} deal`}>
      <div className="p-5 pr-12">
        <p className="text-[12px] font-semibold text-ink-4">{deal.company}</p>
        <p className="mt-0.5 text-[19px] font-bold leading-snug tracking-[-0.02em] text-ink">{deal.name}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Pill tone={deal.stage === 'won' ? 'green' : 'blue'}>{STAGE_META[deal.stage].label}</Pill>
          <span className="text-[15px] font-bold tabular-nums text-ink">{fmtK(deal.value, 1)}</span>
          <span className={cx('flex items-center gap-1 text-[12px] font-semibold', deal.stage === 'won' ? 'text-brand-700' : dd < 0 ? 'text-[#d64545]' : 'text-ink-4')}>
            <CalendarDays size={12} /> {deal.stage === 'won' ? `Won ${fmtDay(deal.close)}` : `Closes ${fmtDay(deal.close)}`}
          </span>
        </div>
      </div>
      <div className="space-y-4 px-5 pb-6">
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[.04]">
          <div className="flex items-center gap-2.5">
            <Avatar name={owner.name} size={30} />
            <div className="min-w-0 flex-1 text-[12.5px]">
              <p className="font-semibold text-ink">{owner.name}</p>
              <p className="text-ink-4">Owner</p>
            </div>
            {contact && (
              <button type="button" onClick={() => onNavigate('contacts', { contact: contact.id })} className="text-right text-[12.5px]">
                <span className="block font-semibold text-ink hover:underline">{contact.name}</span>
                <span className="block text-ink-4">{contact.title}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('companies', partner ? { partner: partner.id } : { company: deal.company })}
            className="mt-3 flex w-full items-center gap-2.5 rounded-xl bg-soft px-3 py-2 text-left text-[12.5px] hover:bg-brand-50"
          >
            <Building2 size={15} className="text-brand-700" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">{partner ? `${partner.code} · ${partner.name}` : deal.company}</span>
              <span className="block text-[11.5px] text-ink-4">{partner ? 'In the ERP partner directory' : 'Joins the partner directory when the deal is won'}</span>
            </span>
            <ChevronRight size={14} className="text-ink-4" />
          </button>
        </div>

        <CustomFieldsForm entity="deal" values={deal.custom} editable={can('deals', 'edit')} onSave={(custom) => dispatch({ type: 'deal/update', id: deal.id, patch: { custom } })} />

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[12px] font-bold uppercase tracking-wide text-ink-4">Quotes</p>
            {can('quotes', 'create') && (
              <Btn variant="soft" icon={Plus} onClick={() => onQuote(null)}>
                New quote
              </Btn>
            )}
          </div>
          {quotes.length === 0 && <p className="rounded-xl bg-soft px-3 py-4 text-center text-[12.5px] text-ink-3">No quotes yet.</p>}
          <div className="space-y-1.5">
            {quotes.map((q) => (
              <button key={q.id} type="button" onClick={() => onQuote(q)} className="flex w-full items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-left ring-1 ring-black/[.04] hover:ring-brand-200">
                <FileText size={16} className="text-ink-3" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-ink">{q.number}</span>
                  <span className="block text-[11.5px] text-ink-4">
                    {fmtDay(q.createdAt)} · {q.lines.length} line{q.lines.length === 1 ? '' : 's'}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-[13px] font-bold tabular-nums text-ink">{fmtMoney(q.total, q.currency)}</span>
                  <Pill tone={QUOTE_STATUS[q.status]?.[1]}>{QUOTE_STATUS[q.status]?.[0]}</Pill>
                </span>
              </button>
            ))}
          </div>
        </div>

        {actions.length > 0 && (
          <div className="space-y-2">
            {actions.map((a) => (
              <a.component key={`${a.module}-${a.id}`} deal={deal} quote={quotes.find((q) => q.status === 'accepted')} onNavigate={onNavigate} />
            ))}
          </div>
        )}
      </div>
    </Drawer>
  );
}
