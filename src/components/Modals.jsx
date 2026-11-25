import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, CircleAlert, CircleCheck, Search, X } from 'lucide-react';
import { Children, cloneElement, useEffect, useMemo, useRef, useState } from 'react';
import { CHANNELS, CONTACT_CHANNELS, CUSTOMER_CHANNELS } from '../data/channels';
import { STAGES, STAGE_META, repById, useAccess, useReps, useStore, useUi } from '../store';
import { canRole, roleFor } from '../lib/access';
import { TODAY_ISO, addDays, fmtK } from '../lib/format';
import { canStart, demoNow, replyWindow, stripAccents } from '../lib/messaging';
import { ChannelTile } from './ChannelIcon';
import { Avatar, Btn, Field, Modal, Segmented, cx, inputCls } from './ui';

const navigateTo = (page, params = null) => window.dispatchEvent(new CustomEvent('vvs:navigate', { detail: { page, params } }));

/* ---------- CRM access helpers shared by the CRM screens ---------- */

// "Your role can’t …" wording per [resource.action] (resources/actions: PERMISSIONS.crm in src/data/erp.js)
const DENY = {
  'deals.create': 'create deals',
  'deals.edit': 'move or edit deals',
  'deals.delete': 'delete deals',
  'deals.export': 'export deals',
  'contacts.create': 'add contacts',
  'contacts.edit': 'edit contacts or log activity',
  'contacts.delete': 'delete contacts',
  'contacts.export': 'export contacts',
  'tasks.create': 'add tasks',
  'tasks.edit': 'complete or edit tasks',
  'tasks.delete': 'delete tasks',
  'inbox.reply': 'reply to conversations',
  'inbox.assign': 'reassign conversations',
  'inbox.close': 'close or reopen conversations',
  'reports.export': 'export reports',
  'channels.manage': 'connect or manage channels',
  'settings.manage': 'change CRM settings',
};
export const denyText = (resource, action) => `Your role can’t ${DENY[`${resource}.${action}`] || `${action} ${resource}`}`;

// Vietnamese names put the family name first ("Ngô Thùy Linh" → Linh); western ones the given name ("Ava Patel" → Ava)
const VN_FAMILY = new Set(['nguyen', 'tran', 'le', 'pham', 'hoang', 'huynh', 'phan', 'vu', 'vo', 'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'trinh', 'dinh', 'lam', 'truong', 'luong']);
// marks only Vietnamese uses: đ, dot below, hook above, horn (ơ ư), breve (ă)
const VN_MARKS = /[đĐ̛̣̉̆]/;
/** What to call someone: their preferred name when set, else a guess from the full name. Accepts a name or a person {name, nick}. */
export function givenName(who = '') {
  if (who && typeof who === 'object') return who.nick || givenName(who.name || '');
  const name = who;
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || '';
  const vn = VN_MARKS.test(String(name).normalize('NFD')) || VN_FAMILY.has(stripAccents(parts[0]).toLowerCase());
  return vn ? parts[parts.length - 1] : parts[0];
}

/**
 * The effective user's CRM permissions and the people they can hand records to.
 * can(resource, action) · reps: ERP users who can own records · scopedReps: those inside the role's data scope ·
 * defaultOwner: the user themself when they can own records, else the first rep · byPerson: sort ids me-first, then by tenure.
 */
export function useCrm() {
  const access = useAccess();
  const { fullState } = useStore();
  const reps = useReps();
  return useMemo(() => {
    const { me, owners } = access;
    const can = (resource, action = 'view') => access.can('crm', resource, action);
    const inScope = (id) => !owners || owners.has(id);
    const scopedReps = reps.filter((r) => inScope(r.id));
    const canOwn = reps.some((r) => r.id === me.id);
    const defaultOwner = canOwn ? me.id : (scopedReps[0] || reps[0])?.id || me.id;
    const { users, roles } = fullState.erp;
    const joined = Object.fromEntries(users.map((u) => [u.id, u.joined || '']));
    const byPerson = (a, b) => {
      if (a === b) return 0;
      if (a === me.id || b === me.id) return a === me.id ? -1 : 1;
      return (joined[a] || '9999').localeCompare(joined[b] || '9999') || repById(a).name.localeCompare(repById(b).name);
    };
    // who a conversation can be handed to: sellers plus anyone else who answers the inbox, inside the data scope
    const inboxIds = new Set([...scopedReps.map((r) => r.id), ...users.filter((u) => u.status === 'active' && inScope(u.id) && canRole(roleFor(u, 'crm', roles), 'inbox', 'reply')).map((u) => u.id)]);
    const assignees = [...inboxIds].map((id) => reps.find((r) => r.id === id) || repById(id)).sort((a, b) => a.name.localeCompare(b.name));
    return { me, can, deny: denyText, reps, scopedReps, assignees, inScope, canOwn, defaultOwner, byPerson };
  }, [access, reps, fullState.erp.users, fullState.erp.roles]);
}

/** The control as-is when ok; otherwise disabled, with a "Your role can’t …" tooltip on a wrapper (disabled buttons get no hover) */
export function Locked({ ok, why, className, children }) {
  if (ok) return children;
  const child = Children.only(children);
  return (
    <span title={why} className={cx('inline-flex cursor-not-allowed', className)}>
      {cloneElement(child, { disabled: true, 'aria-disabled': true, onClick: undefined, title: undefined })}
    </span>
  );
}

function NewDeal({ open, onClose, props }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const { reps, scopedReps, defaultOwner } = useCrm();
  // owners the user may hand a deal to: reps inside their data scope (a deal given to someone outside it would vanish from their view)
  const owners = scopedReps.length ? scopedReps : reps;
  const blank = { name: '', contact: state.contacts[0]?.id || '', value: '', stage: 'lead', close: addDays(TODAY_ISO, 30), owner: defaultOwner };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (!open) return;
    // props.contact: opened from a contact (drawer "+ Add"); the deal goes to that person and their owner
    const pre = props?.contact && state.contacts.find((c) => c.id === props.contact);
    const preOwner = pre && owners.some((r) => r.id === pre.owner) ? pre.owner : defaultOwner;
    setF({ ...blank, stage: props?.stage || 'lead', ...(pre ? { contact: pre.id, owner: preOwner } : {}) });
  }, [open, props]); // eslint-disable-line
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const contact = state.contacts.find((c) => c.id === f.contact);
  const valid = f.name.trim() && Number(f.value) > 0 && contact;
  const ownerOptions = owners.some((r) => r.id === f.owner) ? owners : [...owners, repById(f.owner)];
  const submit = (e) => {
    e?.preventDefault();
    if (!valid) return;
    dispatch({ type: 'deal/add', deal: { name: f.name.trim(), contact: f.contact, company: contact.company, value: Number(f.value), stage: f.stage, close: f.stage === 'won' ? TODAY_ISO : f.close, owner: f.owner } });
    toast(`Deal added · ${contact.company} · ${fmtK(Number(f.value), 1)}`);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="New deal" subtitle="It lands on the pipeline board right away." footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={submit} disabled={!valid}>Create deal</Btn></>}>
      <form onSubmit={submit} className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Deal name">
            <input autoFocus className={inputCls} placeholder="e.g. Annual platform license" value={f.name} onChange={set('name')} />
          </Field>
        </div>
        <Field label="Contact">
          <select className={inputCls} value={f.contact} onChange={set('contact')}>
            {!state.contacts.length && <option value="">Add a contact first</option>}
            {state.contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.company}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Value ($K)">
          <input className={inputCls} inputMode="decimal" type="number" min="0" step="0.1" placeholder="25" value={f.value} onChange={set('value')} />
        </Field>
        <Field label="Stage">
          <select className={inputCls} value={f.stage} onChange={set('stage')}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_META[s].label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Expected close">
          <input className={inputCls} type="date" value={f.close} onChange={set('close')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Owner">
            <select className={inputCls} value={f.owner} onChange={set('owner')}>
              {ownerOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function NewTask({ open, onClose, props }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const blank = { title: '', type: 'todo', due: TODAY_ISO, time: '', contact: '', priority: 'medium' };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (!open) return;
    // every open starts from blank; only the fields the form knows are taken from a prefill
    const p = props?.prefill || {};
    setF({ title: p.title || '', type: p.type || 'todo', due: p.due || TODAY_ISO, time: p.time || '', contact: p.contact || '', priority: p.priority || 'medium' });
  }, [open, props]); // eslint-disable-line
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = (e) => {
    e?.preventDefault();
    if (!f.title.trim()) return;
    dispatch({ type: 'task/add', task: { ...f, title: f.title.trim(), time: f.time || null, contact: f.contact || null } });
    toast('Task added');
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="New task" subtitle="Calls, emails, meetings or plain to-dos." footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={submit} disabled={!f.title.trim()}>Add task</Btn></>}>
      <form onSubmit={submit} className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Task">
            <input autoFocus className={inputCls} placeholder="e.g. Send proposal to Fjord" value={f.title} onChange={set('title')} />
          </Field>
        </div>
        {/* not a <label>: a label around a button group makes clicks on its caption/whitespace press "Call" */}
        <div className="sm:col-span-2" role="group" aria-labelledby="nt-type">
          <span id="nt-type" className="mb-1.5 block text-[12px] font-semibold text-ink-2">
            Type
          </span>
          <Segmented size="sm" value={f.type} onChange={(v) => setF((s) => ({ ...s, type: v }))} options={[{ value: 'call', label: 'Call' }, { value: 'email', label: 'Email' }, { value: 'meeting', label: 'Meeting' }, { value: 'todo', label: 'To-do' }]} />
        </div>
        <Field label="Due date">
          <input className={inputCls} type="date" value={f.due} onChange={set('due')} />
        </Field>
        <Field label="Time (optional)">
          <input className={inputCls} type="time" value={f.time} onChange={set('time')} />
        </Field>
        <Field label="Contact (optional)">
          <select className={inputCls} value={f.contact} onChange={set('contact')}>
            <option value="">No contact</option>
            {state.contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.company}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={f.priority} onChange={set('priority')}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function NewContact({ open, onClose }) {
  const { dispatch } = useStore();
  const { toast } = useUi();
  const { defaultOwner } = useCrm();
  const blank = { name: '', title: '', company: '', email: '', phone: '', source: 'organic', owner: defaultOwner };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (open) setF(blank);
  }, [open]); // eslint-disable-line
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const valid = f.name.trim() && f.company.trim();
  const submit = (e) => {
    e?.preventDefault();
    if (!valid) return;
    dispatch({ type: 'contact/add', contact: { ...f, name: f.name.trim(), company: f.company.trim() } });
    toast(`${f.name.trim()} added as a new lead`);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="New contact" subtitle="New contacts start as leads." footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={submit} disabled={!valid}>Add contact</Btn></>}>
      <form onSubmit={submit} className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Full name">
          <input autoFocus className={inputCls} value={f.name} onChange={set('name')} placeholder="Jordan Lee" />
        </Field>
        <Field label="Job title">
          <input className={inputCls} value={f.title} onChange={set('title')} placeholder="Head of Ops" />
        </Field>
        <Field label="Company">
          <input className={inputCls} value={f.company} onChange={set('company')} placeholder="Acme Inc." />
        </Field>
        <Field label="Source">
          <select className={inputCls} value={f.source} onChange={set('source')}>
            {['referral', 'outbound', 'organic', 'events', 'paid'].map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Email">
          <input className={inputCls} type="email" value={f.email} onChange={set('email')} placeholder="jordan@acme.com" />
        </Field>
        <Field label="Phone">
          <input className={inputCls} type="tel" value={f.phone} onChange={set('phone')} placeholder="+1 555 0100" />
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}


/* Identity we can reach a contact at on a channel */
export function contactHandle(contact, channel, conversations = []) {
  const existing = conversations.find((cv) => cv.contact === contact.id && cv.channel === channel);
  if (existing?.handle) return existing.handle;
  const ids = CONTACT_CHANNELS[contact.id] || {};
  if (ids[channel]) return ids[channel];
  if (channel === 'sms' || channel === 'whatsapp' || channel === 'zalo') return contact.phone || null;
  return null;
}

/*
 * What happens if we try to message this contact on this channel.
 * rank orders the usable options: ongoing conversation you can type in, a new free-text one,
 * an ongoing one that needs a template, a new template start, an ongoing one that is blocked.
 */
const WINDOW_NOTE = { template: ' · approved template needed', tag: ' · Human agent tag', paid: ' · billed consultation reply', blocked: ' · waiting for the customer to write' };
export function startRule(contact, channel, state) {
  const conn = state.connections[channel];
  const connected = !!conn && conn.status !== 'disconnected';
  const existing = state.conversations.find((cv) => cv.contact === contact.id && cv.channel === channel);
  const handle = contactHandle(contact, channel, state.conversations);
  if (!connected) return { ok: false, connected: false, handle, existing, text: 'Not connected' };
  if (existing) {
    const w = replyWindow(existing);
    return { ok: true, connected, handle, existing, rank: w.canText ? 0 : w.kind === 'blocked' ? 4 : 2, text: `Continue conversation${WINDOW_NOTE[w.kind] || ''}` };
  }
  const rule = canStart(channel);
  if (rule === 'no') return { ok: false, connected, handle, text: channel === 'messenger' ? 'Customer has to message your Page first' : 'Customer has to press Start on your bot first' };
  if (!handle) return { ok: false, connected, handle, text: channel === 'whatsapp' ? 'No WhatsApp number on file' : 'No phone number on file' };
  if (rule === 'template') {
    if (channel !== 'zalo') return { ok: true, connected, handle, rank: 3, text: 'Starts with an approved template' };
    const [from, to] = CHANNELS.zalo.templateHours;
    const hr = new Date(demoNow()).getHours();
    return { ok: true, connected, handle, rank: 3, text: `Starts with an approved ZBS template${hr >= from && hr < to ? '' : ' · sendable 06:00–22:00'}` };
  }
  return { ok: true, connected, handle, rank: 1, text: channel === 'sms' ? 'Free text · no reply window' : 'Free text' };
}

function NewMessage({ open, onClose, props }) {
  const { state, dispatch } = useStore();
  const { me, can, inScope } = useCrm();
  const [contactId, setContactId] = useState('');
  const [channel, setChannel] = useState('');
  const [q, setQ] = useState('');
  const sent = useRef(false); // one conversation per open, even on a double click during the close animation
  useEffect(() => {
    if (!open) return;
    sent.current = false;
    setContactId(props?.contact || '');
    setChannel(props?.channel || '');
    setQ('');
  }, [open, props]); // eslint-disable-line

  const contact = state.contacts.find((c) => c.id === contactId);
  const list = useMemo(() => {
    const s = stripAccents(q.trim().toLowerCase());
    const digits = q.replace(/\D/g, '');
    return state.contacts
      .filter((c) => !s || stripAccents(`${c.name} ${c.company} ${c.title || ''} ${c.email || ''}`.toLowerCase()).includes(s) || (digits.length >= 3 && (c.phone || '').replace(/\D/g, '').includes(digits)))
      .slice(0, 40);
  }, [state.contacts, q]);

  const rows = contact
    ? CUSTOMER_CHANNELS.map((ch) => ({ ch, ...startRule(contact, ch, state) })).sort((a, b) => Number(b.connected) - Number(a.connected))
    : [];
  // the user's pick if it is usable, else the best-ranked usable option (see startRule)
  const fallback = rows.filter((r) => r.ok).sort((a, b) => a.rank - b.rank)[0];
  const picked = rows.find((r) => r.ch === channel && r.ok) || fallback;
  const pickContact = (id) => {
    setContactId(id);
    setChannel('');
  };

  const submit = () => {
    if (!open || !contact || !picked || sent.current) return;
    sent.current = true;
    // never open a second conversation for the same contact + channel
    const existing = picked.existing || state.conversations.find((cv) => cv.contact === contact.id && cv.channel === picked.ch);
    if (existing) {
      navigateTo('inbox', { conversation: existing.id });
    } else {
      const id = `cv-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      dispatch({
        type: 'conv/add',
        conversation: { id, channel: picked.ch, contact: contact.id, name: contact.name, org: contact.company, handle: picked.handle, phone: contact.phone || null, assignee: contact.owner && inScope(contact.owner) ? contact.owner : me.id, status: 'open', unread: 0, lastUserAt: null, messages: [] },
      });
      navigateTo('inbox', { conversation: id });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New message"
      subtitle="Pick who to reach and on which channel. The reply rules of that channel apply."
      width={540}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn icon={ArrowRight} onClick={submit} disabled={!picked}>
            {picked?.existing ? 'Open conversation' : 'Start conversation'}
          </Btn>
        </>
      }
    >
      {!contact ? (
        <div>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && list[0] && (e.preventDefault(), pickContact(list[0].id))}
              placeholder="Search name, company or phone"
              className={cx(inputCls, 'pl-9')}
              aria-label="Search contacts"
            />
          </div>
          <div className="mt-2 max-h-[300px] overflow-y-auto rounded-xl bg-soft p-1">
            {list.map((c) => (
              <button key={c.id} onClick={() => pickContact(c.id)} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-white">
                <Avatar name={c.name} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-ink">{c.name}</span>
                  <span className="block truncate text-[11.5px] text-ink-4">{[c.title, c.company].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="flex -space-x-1">
                  {CUSTOMER_CHANNELS.filter((ch) => state.conversations.some((cv) => cv.contact === c.id && cv.channel === ch)).map((ch) => (
                    <ChannelTile key={ch} channel={ch} size={18} rounded="rounded-[5px]" className="ring-2 ring-soft" />
                  ))}
                </span>
              </button>
            ))}
            {!list.length && <p className="px-3 py-6 text-center text-[12.5px] text-ink-3">No contacts match “{q}”.</p>}
          </div>
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-3 rounded-xl bg-soft px-3 py-2.5">
            <Avatar name={contact.name} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-ink">{contact.name}</p>
              <p className="truncate text-[11.5px] text-ink-4">{[contact.title, contact.company].filter(Boolean).join(' · ')}</p>
            </div>
            <button onClick={() => pickContact('')} className="rounded-full px-2.5 py-1 text-[12px] font-bold text-brand-700 hover:bg-white">
              Change
            </button>
          </div>
          <p className="mb-1.5 mt-4 text-[12px] font-semibold text-ink-2">Channel</p>
          <div className="space-y-1.5" role="radiogroup" aria-label="Channel">
            {rows.map((r) => {
              const on = picked?.ch === r.ch;
              return (
                <div
                  key={r.ch}
                  role="radio"
                  aria-checked={on}
                  aria-disabled={!r.ok}
                  tabIndex={r.ok ? 0 : -1}
                  onClick={() => r.ok && setChannel(r.ch)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && r.ok && (e.preventDefault(), setChannel(r.ch))}
                  className={cx(
                    'flex min-h-[52px] items-center gap-3 rounded-xl px-3 py-2 outline-none transition',
                    r.ok ? 'cursor-pointer hover:bg-white focus-visible:ring-2 focus-visible:ring-brand-300' : 'opacity-60',
                    on ? 'bg-white shadow-chip ring-1 ring-brand-300' : 'bg-soft',
                  )}
                >
                  <ChannelTile channel={r.ch} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                      {CHANNELS[r.ch].label}
                      {r.handle && <span className="truncate text-[11.5px] font-medium text-ink-4">{r.handle}</span>}
                    </p>
                    <p className={cx('text-[11.5px]', r.ok ? (r.existing ? 'text-brand-700' : 'text-ink-3') : 'text-ink-4')}>{r.text}</p>
                  </div>
                  {!r.connected ? (
                    can('channels', 'manage') && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                        navigateTo('integrations', { channel: r.ch });
                      }}
                      className="rounded-full bg-white px-2.5 py-1 text-[11.5px] font-bold text-brand-700 shadow-chip"
                    >
                      Connect
                    </button>
                    )
                  ) : (
                    on && (
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-600 text-white">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Modal>
  );
}

// a form only opens when the role may submit it (the top bar "+", the command menu and other pages all open forms through here)
const MODAL_PERM = { deal: ['deals', 'create'], task: ['tasks', 'create'], contact: ['contacts', 'create'], message: ['inbox', 'reply'] };

export function Modals() {
  const { modal, closeModal, toast } = useUi();
  const { can } = useCrm();
  const k = modal?.kind;
  const perm = MODAL_PERM[k];
  const allowed = !perm || can(perm[0], perm[1]);
  useEffect(() => {
    if (!k || allowed) return;
    toast(denyText(perm[0], perm[1]), { tone: 'error' });
    closeModal();
  }, [modal]); // eslint-disable-line
  const kind = allowed ? k : null;
  return (
    <>
      <NewDeal open={kind === 'deal'} onClose={closeModal} props={modal?.props} />
      <NewTask open={kind === 'task'} onClose={closeModal} props={modal?.props} />
      <NewContact open={kind === 'contact'} onClose={closeModal} />
      <NewMessage open={kind === 'message'} onClose={closeModal} props={modal?.props} />
    </>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useUi();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex w-[min(420px,calc(100vw-24px))] -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="pointer-events-auto flex w-full items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-[12.5px] text-white shadow-pop"
          >
            {t.tone === 'error' ? <CircleAlert size={16} className="shrink-0 text-[#ff8f86]" /> : <CircleCheck size={16} className="shrink-0 text-[var(--accent-2)]" />}
            <span className="min-w-0 flex-1 break-words">{t.msg}</span>
            {t.conversation && !t.action && (
              <button
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('vvs:navigate', { detail: { page: 'inbox', params: { conversation: t.conversation } } }));
                  dismissToast(t.id);
                }}
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/20"
              >
                Open
              </button>
            )}
            {t.action && (
              <button
                onClick={() => {
                  t.action.run();
                  dismissToast(t.id);
                }}
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/20"
              >
                {t.action.label}
              </button>
            )}
            <button onClick={() => dismissToast(t.id)} className="text-white/50 hover:text-white" aria-label="Dismiss">
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
