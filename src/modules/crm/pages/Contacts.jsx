import { AnimatePresence, motion } from 'framer-motion';
import { Building2, ChevronRight, Mail, MessageCircle, Phone, Plus, Search, SquareKanban, Users, X } from 'lucide-react';
import { ChannelTile } from '../components/ChannelIcon';
import { CustomFieldsForm } from '../components/CustomFields';
import { Locked, contactHandle, givenName, startRule, useCrm } from '../components/Modals';
import { CHANNELS, CONTACT_CHANNELS, CUSTOMER_CHANNELS } from '../data/channels';
import { listTime, stripAccents } from '../lib/messaging';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Avatar, Btn, Card, EASE, Empty, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import { STAGE_META, repById, useMetrics, useStore, useUi } from '../store';
import { useStore as usePlatform } from '../../../platform/store';
import { useI18n } from '../../../platform/i18n';
import { isLeadRecord, withLeadSeed } from '../data/leads';
import { dayDiff, fmtDay, fmtK } from '../../../platform/format';

const SOURCE_TONE = { referral: 'green', outbound: 'blue', organic: 'grey', events: 'amber', paid: 'red' };
const STATUS = { lead: ['Lead', 'amber'], prospect: ['Prospect', 'blue'], customer: ['Customer', 'green'] };
const cap = (s = '') => (s ? s[0].toUpperCase() + s.slice(1) : '—');
const statusOf = (c) => STATUS[c.status] || STATUS.lead;
const ago = (iso) => {
  const d = -dayDiff(iso);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`;
};

function Drawer({ contact: rawContact, onClose, onNavigate }) {
  const { state, dispatch } = useStore();
  const { t } = useI18n();
  const tenantId = usePlatform().state.tenant.id;
  // leads carry their record fields (Do not call, extra emails…) on the contact; the demo leads get theirs from the seed
  const contact = withLeadSeed(rawContact, tenantId);
  const { toast, openModal } = useUi();
  const { can, deny } = useCrm();
  const canLog = can('contacts', 'edit');
  const canReply = can('inbox', 'reply');
  const deals = contact ? state.deals.filter((d) => d.contact === contact.id) : [];
  const tasks = contact ? state.tasks.filter((t) => t.contact === contact.id && !t.done) : [];
  const tf = state.settings.timeFormat;
  const convs = contact ? state.conversations.filter((cv) => cv.contact === contact.id) : [];
  const lastAt = (cv) => cv.messages[cv.messages.length - 1]?.at || 0;
  const latest = [...convs].sort((a, b) => lastAt(b) - lastAt(a))[0];
  // identities on file; rule says whether the button can start a conversation, needs a connection, or can't start at all
  const identities = contact
    ? CUSTOMER_CHANNELS.map((ch) => ({ ch, handle: contactHandle(contact, ch, state.conversations), conv: convs.find((cv) => cv.channel === ch), rule: startRule(contact, ch, state) })).filter(
        (x) => x.conv || (CONTACT_CHANNELS[contact.id] || {})[x.ch] || (x.ch === 'sms' && contact.phone),
      )
    : [];
  useEffect(() => {
    if (!contact) return;
    // let an open dialog (e.g. New message) take Escape first
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('[role="dialog"]') && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [contact, onClose]);
  const message = (ch) => {
    const conv = ch && convs.find((cv) => cv.channel === ch);
    if (conv) onNavigate('inbox', { conversation: conv.id });
    else openModal('message', { contact: contact.id, channel: ch || undefined });
  };
  return (
    <AnimatePresence>
      {contact && (
        <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0b1410]/30" onClick={onClose} />
          <motion.aside
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="absolute bottom-2 right-2 top-2 flex w-[min(400px,calc(100vw-16px))] flex-col overflow-y-auto rounded-[22px] bg-panel shadow-pop"
          >
            <div className="flex items-start gap-3.5 p-5">
              <Avatar name={contact.name} size={52} />
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold tracking-[-0.02em] text-ink">{contact.name}</p>
                <p className="text-[12.5px] text-ink-3">{[contact.title, contact.company].filter(Boolean).join(' · ')}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Pill tone={statusOf(contact)[1]}>{statusOf(contact)[0]}</Pill>
                  <Pill tone={SOURCE_TONE[contact.source]}>{cap(contact.source)}</Pill>
                  {contact.doNotCall && <Pill tone="red">{t('crmLeads.rec.doNotCall')}</Pill>}
                </div>
                {isLeadRecord(contact) && (
                  <button type="button" onClick={() => onNavigate('lead', { lead: contact.id })} className="mt-2 inline-flex items-center gap-1 text-[12px] font-bold text-brand-700">
                    {t('crmLeads.rec.openRecord')}
                    <ChevronRight size={13} />
                  </button>
                )}
              </div>
              <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 px-5">
              <Locked ok={canReply} why={deny('inbox', 'reply')} className="grid">
                <Btn icon={MessageCircle} onClick={() => message(null)} className="!h-9 !px-3">
                  Message
                </Btn>
              </Locked>
              <Locked ok={canLog && !contact.doNotCall} why={contact.doNotCall ? t('crmLeads.rec.dncBlocked', { name: contact.name }) : deny('contacts', 'edit')} className="grid">
                <Btn
                  variant="soft"
                  className="!px-3"
                  icon={Phone}
                  onClick={() => {
                    dispatch({ type: 'contact/touch', id: contact.id });
                    toast(`Call logged with ${contact.name}`);
                  }}
                >
                  Log call
                </Btn>
              </Locked>
              <Locked ok={canLog} why={deny('contacts', 'edit')} className="grid">
                <Btn
                  variant="soft"
                  className="!px-3"
                  icon={Mail}
                  onClick={() => {
                    dispatch({ type: 'contact/touch', id: contact.id });
                    toast(contact.email ? `Email logged · ${contact.email}` : `Email logged with ${contact.name}`);
                  }}
                >
                  Log email
                </Btn>
              </Locked>
            </div>
            <div className="mt-5 space-y-2 px-5 text-[12.5px]">
              {[
                ['Email', contact.email || '—'],
                ['Phone', contact.phone || '—'],
                ['Owner', repById(contact.owner).name],
                ['Last contacted', `${fmtDay(contact.lastContact)} · ${ago(contact.lastContact)}`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-black/[.05] pb-2">
                  <span className="shrink-0 text-ink-4">{k}</span>
                  <span className="truncate text-right font-semibold text-ink-2">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 px-5">
              <p className="mb-2 text-[13px] font-bold text-ink">Channels</p>
              {latest && latest.messages.length > 0 && can('inbox') && (
                <button onClick={() => onNavigate('inbox', { conversation: latest.id })} className="mb-2 flex w-full items-start gap-3 rounded-xl bg-brand-50/70 px-3 py-2.5 text-left ring-1 ring-brand-100 hover:bg-brand-50">
                  <ChannelTile channel={latest.channel} size={22} rounded="rounded-[7px]" className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-brand-700">
                      Latest on {CHANNELS[latest.channel].short}
                      <span className="shrink-0 font-medium text-ink-4">{listTime(lastAt(latest), tf)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-ink-2">
                      {latest.messages[latest.messages.length - 1].dir === 'out' ? 'You: ' : ''}
                      {latest.messages[latest.messages.length - 1].text}
                    </span>
                  </span>
                </button>
              )}
              {identities.length ? (
                identities.map(({ ch, handle, conv, rule }) => {
                  const btn = 'h-8 shrink-0 rounded-full bg-white px-3 text-[11.5px] font-bold text-brand-700 shadow-chip hover:bg-brand-50';
                  return (
                    <div key={ch} className="mb-1.5 flex items-center gap-3 rounded-xl bg-soft px-3 py-2">
                      <ChannelTile channel={ch} size={22} rounded="rounded-[7px]" className={!rule.connected ? 'opacity-70 saturate-[.85]' : ''} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12.5px] font-semibold text-ink">{CHANNELS[ch].label}</span>
                        <span className="block truncate text-[11.5px] text-ink-4">{handle || '—'}</span>
                        {!conv && !rule.ok && <span className="block text-[11px] leading-snug text-ink-4">{rule.connected ? rule.text : 'Channel not connected'}</span>}
                      </span>
                      {conv ? (
                        can('inbox') && (
                          <button onClick={() => message(ch)} className={btn}>
                            Open
                          </button>
                        )
                      ) : !rule.connected ? (
                        can('channels', 'manage') && (
                          <button onClick={() => onNavigate('integrations', { channel: ch })} className={btn}>
                            Connect
                          </button>
                        )
                      ) : rule.ok ? (
                        canReply && (
                          <button onClick={() => message(ch)} className={btn}>
                            Message
                          </button>
                        )
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <p className="text-[12px] text-ink-4">No messaging identities yet.</p>
              )}
            </div>
            <div className="mt-5 px-5">
              <CustomFieldsForm entity="contact" values={contact.custom} editable={can('contacts', 'edit')} onSave={(custom) => dispatch({ type: 'contact/update', id: contact.id, patch: { custom } })} />
            </div>
            {can('deals') && (
            <div className="mt-5 px-5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[13px] font-bold text-ink">Deals</p>
                {can('deals', 'create') && (
                  <button onClick={() => openModal('deal', { contact: contact.id })} className="text-[12px] font-bold text-brand-700">
                    + Add
                  </button>
                )}
              </div>
              {deals.length ? (
                deals.map((d) => (
                  <button key={d.id} onClick={() => onNavigate('deals')} className="mb-1.5 flex w-full items-center gap-3 rounded-xl bg-soft px-3 py-2.5 text-left hover:bg-[#eef1ef]">
                    <SquareKanban size={15} className="text-brand-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-ink">{d.name}</span>
                      <span className="text-[11.5px] text-ink-4">{STAGE_META[d.stage].label}</span>
                    </span>
                    <span className="text-[12.5px] font-bold text-ink">{fmtK(d.value, 1)}</span>
                  </button>
                ))
              ) : (
                <p className="text-[12px] text-ink-4">No deals yet.</p>
              )}
            </div>
            )}
            {can('tasks') && (
            <div className="mb-5 mt-4 px-5">
              <p className="mb-2 text-[13px] font-bold text-ink">Open tasks</p>
              {tasks.length ? (
                tasks.map((t) => (
                  <div key={t.id} className="mb-1.5 flex items-center justify-between rounded-xl bg-soft px-3 py-2.5 text-[12.5px]">
                    <span className="truncate font-semibold text-ink">{t.title}</span>
                    <span className="shrink-0 pl-2 text-ink-4">{fmtDay(t.due)}</span>
                  </div>
                ))
              ) : (
                <p className="text-[12px] text-ink-4">Nothing scheduled.</p>
              )}
            </div>
            )}
            {!can('tasks') && <div className="h-5 shrink-0" />}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function Contacts({ onNavigate, params }) {
  const { state } = useStore();
  const { openModal } = useUi();
  const { me, can } = useCrm();
  const m = useMetrics();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('recent');
  const [openId, setOpenId] = useState(params?.contact || null);
  useEffect(() => setOpenId(params?.contact || null), [params]);
  const closeDrawer = useCallback(() => setOpenId(null), []);

  const openByContact = useMemo(() => {
    const map = {};
    for (const d of state.deals) if (d.stage !== 'won') map[d.contact] = (map[d.contact] || 0) + d.value;
    return map;
  }, [state.deals]);

  const rows = useMemo(() => {
    // accent-insensitive, and contacts added without an email/title don't match "undefined"
    const s = stripAccents(q.trim().toLowerCase());
    let list = state.contacts.filter((c) => (status === 'all' || c.status === status) && (!s || stripAccents(`${c.name} ${c.company} ${c.email || ''} ${c.title || ''}`.toLowerCase()).includes(s)));
    if (sort === 'recent') list = [...list].sort((a, b) => b.lastContact.localeCompare(a.lastContact));
    if (sort === 'stale') list = [...list].sort((a, b) => a.lastContact.localeCompare(b.lastContact));
    if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'value') list = [...list].sort((a, b) => (openByContact[b.id] || 0) - (openByContact[a.id] || 0));
    return list;
  }, [state.contacts, q, status, sort, openByContact]);

  const companies = new Set(state.contacts.map((c) => c.company)).size;
  const counts = { all: state.contacts.length, lead: 0, prospect: 0, customer: 0 };
  state.contacts.forEach((c) => (counts[c.status] = (counts[c.status] || 0) + 1));

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow="People"
        title="Contacts"
        subtitle={`${state.contacts.length} people across ${companies} companies. ${m.newLeads} new leads this month.`}
        actions={
          can('contacts', 'create') && (
            <Btn icon={Plus} onClick={() => openModal('contact')}>
              New contact
            </Btn>
          )
        }
      />

      <Reveal i={1} className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full min-w-[200px] sm:w-auto sm:flex-1 sm:max-w-[320px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, company, email" className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-4 text-[16px] text-ink outline-none ring-1 ring-black/[.03] placeholder:text-ink-4 focus:bg-white focus:ring-brand-300 sm:text-[13px]" />
        </div>
        <div className="scroll-x -mx-1 -my-1.5 w-[calc(100%+8px)] overflow-x-auto px-1 py-1.5 sm:mx-0 sm:w-auto sm:px-0">
          <Segmented
            size="sm"
            value={status}
            onChange={setStatus}
            className="bg-[#f1f3f2]"
            options={[
              { value: 'all', label: `All ${counts.all}` },
              { value: 'lead', label: `Leads ${counts.lead}` },
              { value: 'prospect', label: `Prospects ${counts.prospect}` },
              { value: 'customer', label: `Customers ${counts.customer}` },
            ]}
          />
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="h-10 w-full rounded-full bg-white px-3.5 text-[16px] font-semibold text-ink-2 shadow-chip outline-none sm:ml-auto sm:w-auto sm:text-[13px]">
          <option value="recent">Recently contacted</option>
          <option value="stale">Longest without contact</option>
          <option value="value">Open deal value</option>
          <option value="name">Name A–Z</option>
        </select>
      </Reveal>

      <Reveal i={2}>
        <Card className="overflow-hidden p-1.5">
          {rows.length === 0 ? (
            state.contacts.length === 0 ? (
              <Empty icon={Users} title="No contacts in your view yet" text="Contacts you own, or that are linked to your deals, tasks and conversations, show up here." />
            ) : (
              <Empty icon={Users} title="No contacts match" text="Try another search or status." />
            )
          ) : (
            <>
            <ul className="divide-y divide-black/[.05] sm:hidden" aria-label="Contacts">
              {rows.map((c) => (
                <li key={c.id}>
                  <button onClick={() => setOpenId(c.id)} className="flex w-full items-start gap-3 rounded-xl px-2.5 py-3 text-left transition active:bg-white">
                    <Avatar name={c.name} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-ink">{c.name}</span>
                        <span className="shrink-0 text-[13px] font-bold tabular-nums text-ink">{openByContact[c.id] ? fmtK(openByContact[c.id], 1) : ''}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] text-ink-3">{[c.company, c.title].filter(Boolean).join(' · ')}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Pill tone={statusOf(c)[1]}>{statusOf(c)[0]}</Pill>
                        <Pill tone={SOURCE_TONE[c.source] || 'grey'}>{cap(c.source)}</Pill>
                        <span className={cx('ml-auto text-[11.5px] font-medium', -dayDiff(c.lastContact) >= 10 ? 'text-[#d64545]' : 'text-ink-4')}>{ago(c.lastContact)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-separate border-spacing-0 text-left max-md:[&_td]:px-2.5 max-md:[&_th]:px-2.5 lg:min-w-[760px]">
                <thead>
                  <tr className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-4">
                    <th className="px-3 py-2.5 font-bold">Name</th>
                    <th className="px-3 py-2.5 font-bold">Company</th>
                    <th className="px-3 py-2.5 font-bold">Status</th>
                    <th className="hidden px-3 py-2.5 font-bold lg:table-cell">Source</th>
                    <th className="hidden px-3 py-2.5 font-bold lg:table-cell">Owner</th>
                    <th className="px-3 py-2.5 font-bold">Last contact</th>
                    <th className="px-3 py-2.5 text-right font-bold">Open deals</th>
                    <th className="hidden w-8 lg:table-cell" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => {
                    const days = -dayDiff(c.lastContact);
                    return (
                      <tr
                        key={c.id}
                        tabIndex={0}
                        aria-label={`Open ${c.name}`}
                        onClick={() => setOpenId(c.id)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpenId(c.id))}
                        className="group cursor-pointer outline-none focus-visible:[&>td]:bg-brand-50 text-[12.5px] [&>td]:border-t [&>td]:border-black/[.045] [&>td]:bg-white/0 hover:[&>td]:bg-white">
                        <td className="rounded-l-xl px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={c.name} size={32} />
                            <div className="min-w-0 max-lg:max-w-[140px] max-md:max-w-[120px]">
                              <p className="truncate font-semibold text-ink">{c.name}</p>
                              <p className="truncate text-[11.5px] text-ink-4">{c.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="flex items-center gap-1.5 font-semibold text-ink-2">
                            <Building2 size={13} className="text-ink-4" />
                            {c.company}
                          </p>
                          <p className="text-[11.5px] text-ink-4">{c.title}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <Pill tone={statusOf(c)[1]}>{statusOf(c)[0]}</Pill>
                        </td>
                        <td className="hidden px-3 py-2.5 lg:table-cell">
                          <Pill tone={SOURCE_TONE[c.source] || 'grey'}>{cap(c.source)}</Pill>
                        </td>
                        <td className="hidden px-3 py-2.5 text-ink-2 lg:table-cell">
                          <span className="flex items-center gap-2">
                            <Avatar name={repById(c.owner).name} size={22} me={c.owner === me.id} />
                            {givenName(repById(c.owner))}
                          </span>
                        </td>
                        <td className={cx('whitespace-nowrap px-3 py-2.5 font-medium', days >= 10 ? 'text-[#d64545]' : 'text-ink-3')}>{ago(c.lastContact)}</td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink max-lg:rounded-r-xl">{openByContact[c.id] ? fmtK(openByContact[c.id], 1) : <span className="font-medium text-ink-4">—</span>}</td>
                        <td className="hidden rounded-r-xl pr-2 text-ink-4 lg:table-cell">
                          <ChevronRight size={15} className="opacity-0 transition group-hover:opacity-100" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Card>
      </Reveal>

      <Drawer contact={state.contacts.find((c) => c.id === openId)} onClose={closeDrawer} onNavigate={onNavigate} />
    </div>
  );
}
