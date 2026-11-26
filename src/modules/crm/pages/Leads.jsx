// Leads: open, converted and disqualified leads with their stage progress. Opens the lead record.
import { ChevronRight, Plus, Search, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useStore as usePlatform } from '../../../platform/store';
import { Avatar, Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import { givenName, useCrm } from '../components/Modals';
import { RATING_TONE } from '../components/lead/LeadParts';
import { LEAD_STAGES, isLeadRecord, leadProgress, leadStageOf, leadStatus, withLeadSeed } from '../data/leads';
import { stripAccents } from '../lib/messaging';
import { repById, useStore, useUi } from '../store';

function Progress({ lead }) {
  const { t } = useI18n();
  const st = leadStatus(lead);
  const pct = st === 'converted' ? 100 : leadProgress(lead);
  return (
    <span className="block min-w-[120px]">
      <span className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-ink-2">
        <span className="truncate">{st === 'open' ? t(`crmLeads.stage.${leadStageOf(lead)}`) : t(`crmLeads.status.${st}`)}</span>
        <span className="tabular-nums text-ink-4">{pct}%</span>
      </span>
      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#e6e9e7]">
        <span className={cx('block h-full rounded-full', st === 'disqualified' ? 'bg-ink-4' : 'bg-brand-500')} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

export default function Leads({ onNavigate }) {
  const { t, fmt } = useI18n();
  const { state } = useStore();
  const platform = usePlatform();
  const tenantId = platform.state.tenant.id;
  const { openModal } = useUi();
  const { me, can } = useCrm();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('open');
  const [stage, setStage] = useState('all');

  const leads = useMemo(() => state.contacts.filter(isLeadRecord).map((c) => withLeadSeed(c, tenantId)), [state.contacts, tenantId]);
  const counts = useMemo(() => {
    const c = { open: 0, converted: 0, disqualified: 0, all: leads.length };
    leads.forEach((l) => (c[leadStatus(l)] += 1));
    return c;
  }, [leads]);
  const qualified = leads.filter((l) => leadStatus(l) === 'open' && leadStageOf(l) === 'qualified').length;
  const rows = useMemo(() => {
    const s = stripAccents(q.trim().toLowerCase());
    return leads
      .filter((l) => (status === 'all' || leadStatus(l) === status) && (stage === 'all' || (leadStatus(l) === 'open' && leadStageOf(l) === stage)))
      .filter((l) => !s || stripAccents(`${l.name} ${l.company} ${l.email || ''} ${l.title || ''}`.toLowerCase()).includes(s))
      .sort((a, b) => (b.created || '').localeCompare(a.created || '') || a.name.localeCompare(b.name));
  }, [leads, q, status, stage]);
  const open = (l) => onNavigate('lead', { lead: l.id });
  const created = (l) => (l.created ? fmt.date(`${l.created}T00:00:00`, { day: 'numeric', month: 'short' }) : '—');

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('crmLeads.list.eyebrow')}
        title={t('crmLeads.list.title')}
        subtitle={t('crmLeads.list.subtitle', { count: counts.open, qualified })}
        actions={
          can('contacts', 'create') && (
            <Btn icon={Plus} onClick={() => openModal('contact')}>
              {t('crmLeads.list.newLead')}
            </Btn>
          )
        }
      />
      <Reveal i={1} className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full min-w-[200px] sm:w-auto sm:max-w-[320px] sm:flex-1">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('crmLeads.list.search')} aria-label={t('crmLeads.list.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-4 text-[16px] text-ink outline-none ring-1 ring-black/[.03] placeholder:text-ink-4 focus:bg-white focus:ring-brand-300 sm:text-[13px]" />
        </div>
        <div className="scroll-x -mx-1 -my-1.5 w-[calc(100%+8px)] overflow-x-auto px-1 py-1.5 sm:mx-0 sm:w-auto sm:px-0">
          <Segmented size="sm" value={status} onChange={(v) => (setStatus(v), v !== 'open' && setStage('all'))} className="bg-[#f1f3f2]" options={['open', 'converted', 'disqualified', 'all'].map((k) => ({ value: k, label: t(`crmLeads.list.filter.${k}`, { count: counts[k] }) }))} />
        </div>
        <select value={stage} onChange={(e) => (setStage(e.target.value), e.target.value !== 'all' && setStatus('open'))} aria-label={t('crmLeads.list.stageFilter')} className="h-10 w-full rounded-full bg-white px-3.5 text-[16px] font-semibold text-ink-2 shadow-chip outline-none sm:ml-auto sm:w-auto sm:text-[13px]">
          <option value="all">{t('crmLeads.list.stageAll')}</option>
          {LEAD_STAGES.map((s) => (
            <option key={s} value={s}>
              {t(`crmLeads.stage.${s}`)}
            </option>
          ))}
        </select>
      </Reveal>
      <Reveal i={2}>
        <Card className="overflow-hidden p-1.5">
          {rows.length === 0 ? (
            leads.length === 0 ? <Empty icon={UserPlus} title={t('crmLeads.list.none')} text={t('crmLeads.list.noneText')} /> : <Empty icon={UserPlus} title={t('crmLeads.list.empty')} text={t('crmLeads.list.emptyText')} />
          ) : (
            <>
              <ul className="divide-y divide-black/[.05] sm:hidden" aria-label={t('crmLeads.list.title')}>
                {rows.map((l) => (
                  <li key={l.id}>
                    <button type="button" onClick={() => open(l)} data-lead-row={l.id} className="flex w-full items-start gap-3 rounded-xl px-2.5 py-3 text-left transition active:bg-white">
                      <Avatar name={l.name} size={38} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[13.5px] font-semibold text-ink">{l.name}</span>
                          <span className="shrink-0 text-[11.5px] text-ink-4">{created(l)}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[12px] text-ink-3">{[l.company, l.title].filter(Boolean).join(' · ')}</span>
                        <span className="mt-2 flex items-center gap-2">
                          <span className="min-w-0 flex-1">
                            <Progress lead={l} />
                          </span>
                          {l.rating && <Pill tone={RATING_TONE[l.rating]}>{t(`crmLeads.rating.${l.rating}`)}</Pill>}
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
                      <th className="px-3 py-2.5 font-bold">{t('crmLeads.list.col.name')}</th>
                      <th className="px-3 py-2.5 font-bold">{t('crmLeads.list.col.company')}</th>
                      <th className="px-3 py-2.5 font-bold">{t('crmLeads.list.col.stage')}</th>
                      <th className="hidden px-3 py-2.5 font-bold md:table-cell">{t('crmLeads.list.col.rating')}</th>
                      <th className="hidden px-3 py-2.5 font-bold lg:table-cell">{t('crmLeads.list.col.owner')}</th>
                      <th className="px-3 py-2.5 font-bold">{t('crmLeads.list.col.created')}</th>
                      <th className="hidden w-8 lg:table-cell" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((l) => (
                      <tr
                        key={l.id}
                        tabIndex={0}
                        data-lead-row={l.id}
                        aria-label={t('crmLeads.list.open', { name: l.name })}
                        onClick={() => open(l)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(l))}
                        className="group cursor-pointer text-[12.5px] outline-none focus-visible:[&>td]:bg-brand-50 [&>td]:border-t [&>td]:border-black/[.045] hover:[&>td]:bg-white"
                      >
                        <td className="rounded-l-xl px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={l.name} size={32} />
                            <div className="min-w-0 max-lg:max-w-[140px]">
                              <p className="truncate font-semibold text-ink">{l.name}</p>
                              <p className="truncate text-[11.5px] text-ink-4">{l.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-ink-2">{l.company}</p>
                          <p className="text-[11.5px] text-ink-4">{l.industry || l.title}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <Progress lead={l} />
                        </td>
                        <td className="hidden px-3 py-2.5 md:table-cell">{l.rating ? <Pill tone={RATING_TONE[l.rating]}>{t(`crmLeads.rating.${l.rating}`)}</Pill> : <span className="text-ink-4">—</span>}</td>
                        <td className="hidden px-3 py-2.5 text-ink-2 lg:table-cell">
                          <span className="flex items-center gap-2">
                            <Avatar name={repById(l.owner).name} size={22} me={l.owner === me.id} />
                            {givenName(repById(l.owner))}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-ink-3 max-lg:rounded-r-xl">{created(l)}</td>
                        <td className="hidden rounded-r-xl pr-2 text-ink-4 lg:table-cell">
                          <ChevronRight size={15} className="opacity-0 transition group-hover:opacity-100" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      </Reveal>
    </div>
  );
}
