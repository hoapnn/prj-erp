// This quarter: deals won, leads created and opportunities due to close in the current quarter, in one place.
import { ChevronRight, FileText, SquareKanban, Trophy, UserPlus } from 'lucide-react';
import { useMemo } from 'react';
import { QUARTER_END, dayDiff, fmtK } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useStore as usePlatform } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Avatar, Btn, Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { isLeadRecord, leadProgress, leadStageOf, leadStatus, withLeadSeed } from '../data/leads';
import { STAGE_META, repById, useStore } from '../store';
import { useCrm } from '../components/Modals';

const Q_START = '2026-10-01';
const inQ = (iso) => !!iso && iso >= Q_START && iso <= QUARTER_END;

function List({ title, subtitle, rows, empty, more, onMore, testid }) {
  return (
    <Card className="flex flex-col p-4" data-quarter={testid}>
      <CardTitle
        title={title}
        subtitle={subtitle}
        right={
          onMore && (
            <Btn variant="soft" onClick={onMore} className="!h-8 !px-3 text-[12px]">
              {more}
            </Btn>
          )
        }
      />
      {rows.length ? (
        <ul className="mt-3 divide-y divide-black/[.05]">
          {rows.map((r) => (
            <li key={r.key}>
              <button type="button" onClick={r.go} disabled={!r.go} className="group flex w-full items-center gap-3 py-2.5 text-left disabled:cursor-default">
                <Avatar name={r.avatar} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-ink">{r.title}</span>
                  <span className="block truncate text-[11.5px] text-ink-4">{r.meta}</span>
                </span>
                <span className="shrink-0 text-right">{r.right}</span>
                {r.go && <ChevronRight size={14} className="shrink-0 text-ink-4 opacity-0 transition group-hover:opacity-100" />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 pb-4 text-center text-[12.5px] text-ink-4">{empty}</p>
      )}
    </Card>
  );
}

export default function Quarter({ onNavigate }) {
  const { t, fmt } = useI18n();
  const { state } = useStore();
  const tenantId = usePlatform().state.tenant.id;
  const { can } = useCrm();
  const day = (iso) => fmt.date(`${iso}T00:00:00`, { day: 'numeric', month: 'short' });

  const d = useMemo(() => {
    const won = state.deals.filter((x) => x.stage === 'won' && inQ(x.close)).sort((a, b) => b.close.localeCompare(a.close));
    const open = state.deals.filter((x) => x.stage !== 'won' && x.close <= QUARTER_END).sort((a, b) => a.close.localeCompare(b.close));
    const leads = state.contacts
      .filter((c) => isLeadRecord(c) && inQ(c.created))
      .map((c) => withLeadSeed(c, tenantId))
      .sort((a, b) => b.created.localeCompare(a.created));
    const quotes = state.quotes.filter((q) => inQ(q.sentAt));
    const sum = (arr) => arr.reduce((s, x) => s + x.value, 0);
    return { won, open, leads, quotes, wonValue: sum(won), openValue: sum(open), converted: leads.filter((l) => l.converted).length, accepted: quotes.filter((q) => q.status === 'accepted').length };
  }, [state.deals, state.contacts, state.quotes, tenantId]);

  const dealRow = (x) => ({
    key: x.id,
    avatar: x.company,
    title: `${x.company} · ${x.name}`,
    meta: `${repById(x.owner).name} · ${day(x.close)}`,
    right: <span className="text-[12.5px] font-bold tabular-nums text-ink">{fmtK(x.value, 1)}</span>,
    go: can('deals') ? () => onNavigate('deals', { deal: x.id }) : null,
  });

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('crmLeads.quarter.eyebrow')} title={t('crmLeads.quarter.title')} subtitle={t('crmLeads.quarter.subtitle', { weeks: Math.max(0, Math.ceil(dayDiff(QUARTER_END) / 7)) })} />
      <Reveal i={1} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Trophy} label={t('crmLeads.quarter.kWon')} value={fmtK(d.wonValue, 1)} unit={t('crmLeads.quarter.deals', { count: d.won.length })} />
        <Kpi icon={UserPlus} label={t('crmLeads.quarter.kLeads')} value={fmt.number(d.leads.length)} unit={t('crmLeads.quarter.leads', { count: d.converted })} />
        <Kpi icon={SquareKanban} label={t('crmLeads.quarter.kOpen')} value={fmtK(d.openValue, 1)} unit={t('crmLeads.quarter.deals', { count: d.open.length })} />
        <Kpi icon={FileText} label={t('crmLeads.quarter.kQuotes')} value={fmt.number(d.quotes.length)} unit={t('crmLeads.quarter.quotes', { count: d.accepted })} />
      </Reveal>
      <Reveal i={2} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <List testid="won" title={t('crmLeads.quarter.wonTitle')} subtitle={t('crmLeads.quarter.wonSub')} rows={d.won.map(dealRow)} empty={t('crmLeads.quarter.none')} more={t('crmLeads.quarter.allDeals')} onMore={can('deals') ? () => onNavigate('deals') : null} />
        <List
          testid="leads"
          title={t('crmLeads.quarter.leadsTitle')}
          subtitle={t('crmLeads.quarter.leadsSub')}
          rows={d.leads.map((l) => {
            const st = leadStatus(l);
            return {
              key: l.id,
              avatar: l.name,
              title: l.name,
              meta: `${l.company} · ${day(l.created)}`,
              right: <Pill tone={st === 'converted' ? 'green' : st === 'disqualified' ? 'grey' : 'amber'}>{st === 'open' ? `${t(`crmLeads.stage.${leadStageOf(l)}`)} · ${leadProgress(l)}%` : t(`crmLeads.status.${st}`)}</Pill>,
              go: () => onNavigate('lead', { lead: l.id }),
            };
          })}
          empty={t('crmLeads.quarter.none')}
          more={t('crmLeads.quarter.allLeads')}
          onMore={() => onNavigate('leads')}
        />
        <List
          testid="open"
          title={t('crmLeads.quarter.openTitle')}
          subtitle={t('crmLeads.quarter.openSub')}
          rows={d.open.map((x) => ({ ...dealRow(x), meta: `${STAGE_META[x.stage].label} · ${repById(x.owner).name} · ${day(x.close)}` }))}
          empty={t('crmLeads.quarter.none')}
          more={t('crmLeads.quarter.allDeals')}
          onMore={can('deals') ? () => onNavigate('deals') : null}
        />
      </Reveal>
    </div>
  );
}
