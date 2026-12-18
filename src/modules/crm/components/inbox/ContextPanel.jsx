import { Building2, ExternalLink, Link2, SquareCheck, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { CHANNELS } from '../../data/channels';
import { fmtDayTime } from '../../lib/messaging';
import { fmtK } from '../../../../platform/format';
import { STAGE_META, repById, useStore, useUi } from '../../store';
import { ChannelTile } from '../ChannelIcon';
import { Locked, givenName, useCrm } from '../Modals';
import { AssigneeSelect } from './Thread';
import { Avatar, Btn, Pill, cx } from '../../../../ui/ui';

function Row({ k, v }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-[12px]">
      <span className="shrink-0 text-ink-4">{k}</span>
      <span className="min-w-0 text-right font-semibold text-ink-2 [overflow-wrap:anywhere]">{v}</span>
    </div>
  );
}

const RULE_SUMMARY = {
  zalo: 'Free replies for 48h after the customer’s last message, billed consultation messages up to 7 days, then ZBS templates only.',
  whatsapp: 'Free-form replies for 24h after the customer’s last message; approved templates any time after that.',
  messenger: 'Replies within 24h; manual replies with the Human agent tag up to 7 days.',
  sms: 'No reply window. Advertising SMS only 07:00–22:00 and needs a registered brandname.',
  telegram: 'Customers must press Start first; after that you can reply any time.',
};

export default function ContextPanel({ conv, onNavigate, onClose }) {
  const { state, dispatch } = useStore();
  const { toast, openModal } = useUi();
  const { can, deny, defaultOwner } = useCrm();
  const [linkId, setLinkId] = useState('');
  if (!conv) return null;
  const canCreate = can('contacts', 'create');
  const canLink = can('contacts', 'edit');
  const contact = conv.contact && state.contacts.find((c) => c.id === conv.contact);
  const deals = contact ? state.deals.filter((d) => d.contact === contact.id && d.stage !== 'won') : [];
  const openTasks = contact ? state.tasks.filter((t) => t.contact === contact.id && !t.done).length : 0;
  const ch = CHANNELS[conv.channel];
  const started = conv.messages[0]?.at || conv.createdAt;

  const create = () => {
    if (!canCreate) return;
    const id = `c${Date.now().toString(36)}`;
    dispatch({ type: 'contact/add', contact: { id, name: conv.name, title: '', company: conv.org || '', email: '', phone: conv.phone || (conv.channel === 'sms' || conv.channel === 'whatsapp' ? conv.handle : ''), source: 'organic', owner: defaultOwner } });
    dispatch({ type: 'conv/update', id: conv.id, patch: { contact: id } });
    toast(`${conv.name} added to Contacts as a lead`);
  };
  const link = (id) => {
    if (!id || !canLink) return;
    dispatch({ type: 'conv/update', id: conv.id, patch: { contact: id } });
    const c = state.contacts.find((x) => x.id === id);
    toast(`Linked to ${c?.name}`);
    setLinkId('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto p-4">
      {onClose && (
        <button onClick={onClose} className="-mr-1.5 -mt-1.5 mb-0 ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-white sm:mb-1 sm:mr-0 sm:mt-0 sm:h-8 sm:w-8 xl:hidden" aria-label="Close details">
          <X size={15} />
        </button>
      )}
      {contact ? (
        <div>
          <div className="flex flex-col items-center text-center">
            <Avatar name={contact.name} size={56} />
            <p className="mt-2.5 max-w-full text-[15px] font-bold tracking-[-0.01em] text-ink [overflow-wrap:anywhere]">{contact.name}</p>
            <p className="max-w-full text-[12px] text-ink-3 [overflow-wrap:anywhere]">{[contact.title, contact.company].filter(Boolean).join(' · ')}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <Pill tone={contact.status === 'customer' ? 'green' : contact.status === 'lead' ? 'amber' : 'blue'} className="capitalize">
                {contact.status}
              </Pill>
              <Pill tone="grey">Owner · {givenName(repById(contact.owner))}</Pill>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Locked ok={can('contacts')} why="Your role can’t open contacts" className="grid">
              <Btn variant="soft" icon={ExternalLink} className="max-sm:h-11" onClick={() => onNavigate('contacts', { contact: contact.id })}>
                Contact
              </Btn>
            </Locked>
            <Locked ok={can('tasks', 'create')} why={deny('tasks', 'create')} className="grid">
              <Btn variant="soft" icon={SquareCheck} className="max-sm:h-11" onClick={() => openModal('task', { prefill: { title: `Follow up with ${givenName(contact.name)}`, type: 'call', contact: contact.id } })}>
                Add task
              </Btn>
            </Locked>
          </div>
          {can('deals') && (
          <>
          <p className="mb-1.5 mt-5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">Open deals</p>
          {deals.length ? (
            deals.map((d) => (
              <button key={d.id} onClick={() => onNavigate('deals')} className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-left shadow-chip hover:bg-white/80">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-ink">{d.name}</span>
                  <span className="text-[11px] text-ink-4">{STAGE_META[d.stage].label}</span>
                </span>
                <span className="text-[12.5px] font-bold tabular-nums text-ink">{fmtK(d.value, 1)}</span>
              </button>
            ))
          ) : (
            <p className="text-[12px] text-ink-4">No open deals.</p>
          )}
          </>
          )}
          {can('tasks') && (
            <p className={cx('text-[12px] text-ink-3', can('deals') ? 'mt-2' : 'mt-5')}>
              <b className="text-ink-2">{openTasks}</b> open task{openTasks === 1 ? '' : 's'}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white p-4 shadow-chip">
          <div className="flex items-center gap-3">
            <Avatar name={conv.name} size={42} />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-ink">{conv.name}</p>
              {conv.org && (
                <p className="flex items-center gap-1 truncate text-[12px] text-ink-3">
                  <Building2 size={12} /> {conv.org}
                </p>
              )}
            </div>
          </div>
          <p className="mt-3 text-[12.5px] font-semibold text-ink">Not in your CRM yet</p>
          <p className="mt-0.5 text-[11.5px] text-ink-4">Add them as a lead so the conversation shows up on their timeline.</p>
          <Locked ok={canCreate} why={deny('contacts', 'create')} className="mt-3 flex w-full">
            <Btn icon={UserPlus} className={cx('!h-11 w-full sm:!h-9', canCreate && 'mt-3')} onClick={create}>
              Create contact
            </Btn>
          </Locked>
          <div className="relative mt-2" title={canLink ? undefined : deny('contacts', 'edit')}>
            <Link2 size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
            <select
              value={linkId}
              onChange={(e) => {
                setLinkId(e.target.value);
                link(e.target.value);
              }}
              disabled={!canLink}
              aria-label="Link to an existing contact"
              className="h-11 w-full appearance-none rounded-full bg-soft pl-8 pr-3 text-[12px] font-semibold text-ink-2 outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:h-9"
            >
              <option value="">Link to existing contact…</option>
              {[...state.contacts]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.company}
                  </option>
                ))}
            </select>
          </div>
        </div>
      )}

      <p className="mb-1 mt-5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">Channel</p>
      <div className="rounded-2xl bg-white px-3.5 py-2 shadow-chip">
        <div className="flex items-center gap-2 border-b border-black/[.05] py-2">
          <ChannelTile channel={conv.channel} size={22} rounded="rounded-[7px]" />
          <span className="text-[12.5px] font-bold text-ink">{ch.label}</span>
          <span className={cx('ml-auto text-[11px] font-semibold', conv.status === 'closed' ? 'text-ink-4' : 'text-brand-700')}>{conv.status === 'closed' ? 'Closed' : 'Open'}</span>
        </div>
        <Row k={ch.identity || 'Handle'} v={conv.handle} />
        {conv.phone && conv.phone !== conv.handle && <Row k="Phone" v={conv.phone} />}
        {started && <Row k="Started" v={fmtDayTime(started, state.settings.timeFormat)} />}
        <div className="flex items-center justify-between gap-3 py-1.5 text-[12px]">
          <span className="shrink-0 text-ink-4">Assignee</span>
          <AssigneeSelect conv={conv} className="h-11 w-[112px] min-w-0 rounded-lg bg-soft px-2 text-right text-[12px] font-semibold text-ink-2 outline-none sm:h-8" />
        </div>
      </div>
      <p className="mt-3 text-[11.5px] leading-relaxed text-ink-4">{RULE_SUMMARY[conv.channel]}</p>
    </div>
  );
}
