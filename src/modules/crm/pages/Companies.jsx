// Companies: the ERP partner directory (shared with every app) seen from the CRM, plus companies that are
// still only leads. Other modules add their own sections to a company through the partner.detail.tabs slot.
import { Building2, Check, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { PROVINCES, validTaxCode } from '../../../platform/data/vn';
import { fmtK } from '../../../platform/format';
import { slotItems } from '../../../platform/registry';
import { useAccess, useMasterData } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { Avatar, Btn, Empty, Field, PageHeader, Pill, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import { CustomFieldsForm } from '../components/CustomFields';
import { useCrm } from '../components/Modals';
import { STAGE_META, repById, useStore, useUi } from '../store';

const ROLE = { customer: ['Customer', 'green'], supplier: ['Supplier', 'violet'] };
const OUTSIDE = 'Outside Vietnam';
const emptyForm = (p, name = '') => ({
  name: p?.name || name,
  taxCode: p?.taxCode || '',
  roles: p?.roles || ['customer'],
  industry: p?.industry || '',
  website: p?.website || '',
  phone: p?.phone || '',
  email: p?.email || '',
  street: p?.address?.street || '',
  ward: p?.address?.ward || '',
  province: p?.address?.province || (p?.country && p.country !== 'Vietnam' ? OUTSIDE : ''),
  country: p?.country || '',
});

function CompanyDrawer({ target, onClose, onNavigate }) {
  const { state } = useStore();
  const { toast } = useUi();
  const { can, me } = useCrm();
  const md = useMasterData();
  const partner = target?.partnerId ? md.partnerById(target.partnerId) : null;
  const companyName = partner?.name || target?.company || '';
  const creating = !!target && !partner;
  const editable = partner ? can('companies', 'edit') : can('companies', 'create');
  const [f, setF] = useState(emptyForm(null));
  useEffect(() => {
    if (target) setF(emptyForm(partner, target.company || ''));
  }, [target?.partnerId, target?.company]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const contacts = state.contacts.filter((c) => c.company === companyName);
  const deals = state.deals.filter((d) => d.company === companyName);
  const quotes = state.quotes.filter((q) => q.company === companyName);
  const taxOk = validTaxCode(f.taxCode);
  const dupe = creating && md.partnerByName(f.name);
  const valid = f.name.trim() && taxOk && f.roles.length > 0 && !dupe;
  const record = () => ({
    name: f.name.trim(),
    taxCode: f.taxCode.trim(),
    roles: f.roles,
    industry: f.industry.trim(),
    website: f.website.trim(),
    phone: f.phone.trim(),
    email: f.email.trim(),
    address: { street: f.street.trim(), ward: f.ward.trim(), province: f.province === OUTSIDE ? '' : f.province },
    country: f.province === OUTSIDE ? f.country.trim() || 'Other' : 'Vietnam',
  });
  const save = () => {
    if (!valid) return;
    if (partner) {
      md.updatePartner(partner.id, record(), 'crm');
      toast(`${f.name.trim()} saved`);
    } else {
      const p = md.addPartner({ ...record(), owner: me.id, source: 'crm' }, 'crm');
      toast(`${p.name} added to the partner directory as ${p.code}`);
      onClose();
    }
  };
  const access = useAccess();
  // other modules' sections, for the ones the person can see
  const tabs = slotItems('partner.detail.tabs').filter((x) => !x.perm || access.can(x.module, x.perm[0], x.perm[1] || 'view'));
  const toggleRole = (r) => setF((s) => ({ ...s, roles: s.roles.includes(r) ? s.roles.filter((x) => x !== r) : [...s.roles, r] }));

  return (
    <Drawer open={!!target} onClose={onClose} width={520} label={companyName || 'New company'}>
      <div className="flex items-start gap-3.5 p-5 pr-12">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Building2 size={22} />
        </span>
        <div className="min-w-0">
          <p className="text-[18px] font-bold tracking-[-0.02em] text-ink">{companyName || 'New company'}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {partner ? <Pill>{partner.code}</Pill> : <Pill tone="amber">Not in the partner directory</Pill>}
            {(partner?.roles || []).map((r) => (
              <Pill key={r} tone={ROLE[r]?.[1]}>
                {ROLE[r]?.[0] || r}
              </Pill>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-5 px-5 pb-6">
        {creating && target.company && <p className="rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12.5px] text-[#8a560c]">Leads stay in the CRM. Add the company to the partner directory once there’s real business with it; deals that are won add it automatically.</p>}

        <div className="space-y-3">
          <p className="text-[12px] font-bold uppercase tracking-wide text-ink-4">Company details</p>
          <Field label="Name">
            <input disabled={!editable || !!partner} value={f.name} onChange={set('name')} className={inputCls} />
          </Field>
          {dupe && <p className="text-[12px] text-[#b3541e]">{dupe.code} already uses this name.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tax code" hint={taxOk ? null : '10 digits, or 13 for a branch: 0123456789-001'}>
              <input disabled={!editable} value={f.taxCode} onChange={set('taxCode')} placeholder="0123456789" className={cx(inputCls, !taxOk && '!bg-[#fdecea]')} />
            </Field>
            <Field label="Industry">
              <input disabled={!editable} value={f.industry} onChange={set('industry')} className={inputCls} />
            </Field>
          </div>
          <Field label="Relationship">
            <div className="flex gap-2">
              {Object.entries(ROLE).map(([r, [label]]) => (
                <button key={r} type="button" disabled={!editable} onClick={() => toggleRole(r)} aria-pressed={f.roles.includes(r)} className={cx('flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition', f.roles.includes(r) ? 'bg-ink text-white' : 'bg-white text-ink-3 shadow-chip')}>
                  {f.roles.includes(r) && <Check size={13} />} {label}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Province / city">
              <select disabled={!editable} value={f.province} onChange={set('province')} className={inputCls}>
                <option value="">—</option>
                {PROVINCES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
                <option>{OUTSIDE}</option>
              </select>
            </Field>
            {f.province === OUTSIDE ? (
              <Field label="Country">
                <input disabled={!editable} value={f.country} onChange={set('country')} className={inputCls} />
              </Field>
            ) : (
              <Field label="Ward / commune">
                <input disabled={!editable} value={f.ward} onChange={set('ward')} placeholder="Phường Bến Nghé" className={inputCls} />
              </Field>
            )}
          </div>
          <Field label="Street address">
            <input disabled={!editable} value={f.street} onChange={set('street')} className={inputCls} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Phone">
              <input disabled={!editable} value={f.phone} onChange={set('phone')} className={inputCls} />
            </Field>
            <Field label="Email">
              <input disabled={!editable} value={f.email} onChange={set('email')} className={inputCls} />
            </Field>
            <Field label="Website">
              <input disabled={!editable} value={f.website} onChange={set('website')} className={inputCls} />
            </Field>
          </div>
          {editable && (
            <Btn disabled={!valid} onClick={save}>
              {partner ? 'Save changes' : 'Add to partner directory'}
            </Btn>
          )}
        </div>

        {partner && <CustomFieldsForm entity="company" values={partner.custom} editable={can('companies', 'edit')} onSave={(custom) => md.updatePartner(partner.id, { custom }, 'crm')} />}

        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">In the CRM</p>
          <div className="space-y-1">
            {contacts.map((c) => (
              <button key={c.id} type="button" onClick={() => onNavigate('contacts', { contact: c.id })} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-soft">
                <Avatar name={c.name} size={26} />
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <span className="font-semibold text-ink">{c.name}</span> <span className="text-ink-4">{c.title}</span>
                </span>
              </button>
            ))}
            {deals.map((d) => (
              <button key={d.id} type="button" onClick={() => onNavigate('deals', { deal: d.id })} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-[12.5px] hover:bg-soft">
                <span className="min-w-0 truncate font-semibold text-ink">{d.name}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <Pill tone={d.stage === 'won' ? 'green' : 'blue'}>{STAGE_META[d.stage].label}</Pill>
                  <span className="font-bold tabular-nums">{fmtK(d.value, 1)}</span>
                </span>
              </button>
            ))}
            {quotes.length > 0 && <p className="px-2 text-[11.5px] text-ink-4">{quotes.length} quote{quotes.length === 1 ? '' : 's'} · open a deal to see them</p>}
            {contacts.length + deals.length === 0 && <p className="px-2 text-[12.5px] text-ink-4">No contacts or deals in your view.</p>}
          </div>
        </div>

        {partner &&
          tabs.map((tab) => (
            <div key={`${tab.module}-${tab.id}`}>
              <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{tab.label}</p>
              <tab.component partner={partner} onNavigate={onNavigate} />
            </div>
          ))}
      </div>
    </Drawer>
  );
}

export default function Companies({ onNavigate, params }) {
  const { state } = useStore();
  const { can } = useCrm();
  const md = useMasterData();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [target, setTarget] = useState(params?.partner ? { partnerId: params.partner } : params?.company ? { company: params.company } : null);
  useEffect(() => {
    if (params?.partner) setTarget({ partnerId: params.partner });
    else if (params?.company) setTarget(md.partnerByName(params.company) ? { partnerId: md.partnerByName(params.company).id } : { company: params.company });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    const byName = {};
    const key = (n) => String(n).trim().toLowerCase();
    for (const p of md.partners) byName[key(p.name)] = { partner: p, name: p.name, contacts: 0, open: 0, won: 0, owner: p.owner };
    for (const c of state.contacts) {
      const k = key(c.company || '');
      if (!c.company) continue;
      byName[k] ||= { partner: null, name: c.company, contacts: 0, open: 0, won: 0, owner: c.owner };
      byName[k].contacts++;
    }
    for (const d of state.deals) {
      const r = byName[key(d.company)];
      if (!r) continue;
      if (d.stage === 'won') r.won += d.value;
      else r.open += d.value;
    }
    return Object.values(byName);
  }, [md.partners, state.contacts, state.deals]);

  const s = stripAccents(q.trim().toLowerCase());
  const shown = rows
    .filter((r) => (filter === 'all' ? true : filter === 'leads' ? !r.partner : r.partner?.roles.includes(filter)))
    .filter((r) => !s || stripAccents(`${r.name} ${r.partner?.code || ''} ${r.partner?.taxCode || ''}`.toLowerCase()).includes(s))
    .sort((a, b) => b.open + b.won - (a.open + a.won) || a.name.localeCompare(b.name));
  const inDir = rows.filter((r) => r.partner).length;
  const leadsOnly = rows.length - inDir;

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow="Directory"
        title="Companies"
        subtitle={`${inDir} in the partner directory shared by every app${leadsOnly ? ` · ${leadsOnly} still only leads` : ''}.`}
        actions={
          can('companies', 'create') && (
            <Btn icon={Plus} onClick={() => setTarget({ company: '' })}>
              Add company
            </Btn>
          )
        }
      />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={filter} onChange={setFilter} className="bg-[#f1f3f2]" options={[{ value: 'all', label: 'All' }, { value: 'customer', label: 'Customers' }, { value: 'supplier', label: 'Suppliers' }, { value: 'leads', label: 'Leads only' }]} />
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, tax code" aria-label="Search companies" className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={Building2} title="No companies match" text="Try another filter or search." />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-3 py-3">Relationship</th>
                  <th className="px-3 py-3">Province</th>
                  <th className="px-3 py-3 text-right">Contacts</th>
                  <th className="px-3 py-3 text-right">Open pipeline</th>
                  <th className="px-3 py-3 text-right">Won</th>
                  <th className="px-4 py-3">Owner</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.name} onClick={() => setTarget(r.partner ? { partnerId: r.partner.id } : { company: r.name })} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                    <td className="px-4 py-2.5">
                      <span className="block font-semibold text-ink">{r.name}</span>
                      <span className="block text-[11px] text-ink-4">{r.partner ? `${r.partner.code}${r.partner.taxCode ? ` · MST ${r.partner.taxCode}` : ''}` : 'Lead · CRM only'}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex flex-wrap gap-1">
                        {r.partner ? (
                          r.partner.roles.map((x) => (
                            <Pill key={x} tone={ROLE[x]?.[1]}>
                              {ROLE[x]?.[0] || x}
                            </Pill>
                          ))
                        ) : (
                          <Pill tone="amber">Lead</Pill>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-ink-3">{r.partner?.address?.province || r.partner?.country || '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.contacts || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.open ? fmtK(r.open, 1) : '—'}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-brand-700">{r.won ? fmtK(r.won, 1) : '—'}</td>
                    <td className="px-4 py-2.5 text-ink-3">{r.owner ? repById(r.owner).name : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      <CompanyDrawer target={target} onClose={() => setTarget(null)} onNavigate={onNavigate} />
    </div>
  );
}
