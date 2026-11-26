// Lead record: stage bar with progress, convert / disqualify / delete, contact card (several emails and mobiles,
// Do not call, address, source), activity timeline, converted records and the company profile.
import { ArrowLeft, Ban, Building2, ChevronRight, RotateCcw, SquareKanban, Trash2, UserCheck, UserRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TODAY_ISO, fmtK } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useStore as usePlatform } from '../../../platform/store';
import { Btn, Card, Empty, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import { ContactCard, OtherInfo, RATINGS, StageBar } from '../components/lead/LeadParts';
import { ConvertModal, DeleteModal, DisqualifyModal } from '../components/lead/LeadModals';
import { Timeline, useActivity } from '../components/lead/Timeline';
import { Locked, useCrm } from '../components/Modals';
import { leadStageOf, leadStatus, withLeadSeed } from '../data/leads';
import { demoNow } from '../lib/messaging';
import { STAGE_META, repById, useStore, useUi } from '../store';

let seq = 0;
const actId = () => `la${Date.now().toString(36)}${seq++}`;

export default function Lead({ onNavigate, params, recordId }) {
  const { t, fmt } = useI18n();
  const { state, dispatch } = useStore();
  const platform = usePlatform();
  const tenantId = platform.state.tenant.id;
  const { toast, openModal } = useUi();
  const { can, deny, me, scopedReps, reps } = useCrm();
  const id = params?.lead || recordId;
  const raw = state.contacts.find((c) => c.id === id);
  const lead = useMemo(() => withLeadSeed(raw, tenantId), [raw, tenantId]);
  const items = useActivity(lead, state);
  const [tab, setTab] = useState('activity');
  const [modal, setModal] = useState(null);

  if (!lead) {
    return (
      <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
        <Card>
          <Empty icon={UserRound} title={t('crmLeads.rec.notFound')} text={t('crmLeads.rec.notFoundText')} />
          <div className="pb-8 text-center">
            <Btn variant="soft" icon={ArrowLeft} onClick={() => onNavigate('leads')}>
              {t('crmLeads.rec.back')}
            </Btn>
          </div>
        </Card>
      </div>
    );
  }

  const status = leadStatus(lead);
  const canEdit = can('contacts', 'edit');
  const editable = canEdit && status === 'open';
  const canTask = can('tasks', 'create');
  const ownerReps = scopedReps.length ? scopedReps : reps;
  const deal = lead.converted?.deal && state.deals.find((d) => d.id === lead.converted.deal);
  const lastActivity = items.find((a) => a.kind !== 'system' && a.at <= demoNow())?.at || null;
  const blocked = state.deals.some((d) => d.contact === lead.id) || state.conversations.some((c) => c.contact === lead.id);

  const save = (patch, activity) => {
    const acts = activity ? [{ id: actId(), by: me.id, at: demoNow(), ...activity }, ...(lead.activities || [])] : undefined;
    dispatch({ type: 'contact/update', id: lead.id, patch: { ...patch, ...(acts ? { activities: acts } : {}), updated: demoNow() } });
  };
  const log = ({ kind, text, subject }) => {
    save({ lastContact: TODAY_ISO }, { kind, text, subject });
    toast(t(`crmLeads.rec.logged.${kind}`));
  };
  const setStage = (s) => save({ leadStage: s }, { kind: 'system', text: t('crmLeads.rec.sys.stage', { stage: t(`crmLeads.stage.${s}`) }) });
  const convert = (d) => {
    let dealId = null;
    if (d) dealId = dispatch({ type: 'deal/add', deal: { name: d.name, contact: lead.id, company: lead.company, value: d.value, stage: 'qualified', close: d.close, owner: d.owner } });
    save(
      { status: 'prospect', leadStage: 'qualified', converted: { at: TODAY_ISO, by: me.id, deal: dealId } },
      { kind: 'system', text: d ? t('crmLeads.rec.sys.convertedDeal', { deal: d.name }) : t('crmLeads.rec.sys.converted') },
    );
    setModal(null);
    setTab('converted');
    toast(t('crmLeads.rec.convertDone', { name: lead.name }));
  };
  const disqualify = ({ reason, note }) => {
    save({ disqualified: { reason, note, at: TODAY_ISO, by: me.id } }, { kind: 'system', text: t('crmLeads.rec.sys.disqualified', { reason: t(`crmLeads.reason.${reason}`) }) + (note ? `\n${note}` : '') });
    setModal(null);
    toast(t('crmLeads.rec.disqDone', { name: lead.name }));
  };
  const reopen = () => {
    save({ disqualified: null }, { kind: 'system', text: t('crmLeads.rec.sys.reopened') });
    toast(t('crmLeads.rec.reopenDone', { name: lead.name }));
  };
  const remove = () => {
    dispatch({ type: 'contact/remove', id: lead.id });
    setModal(null);
    toast(t('crmLeads.rec.deleteDone', { name: lead.name }));
    onNavigate('leads');
  };

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5" data-lead={lead.id}>
      <Reveal i={0} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <nav className="flex min-w-0 items-center gap-1.5 text-[13px]" aria-label="Breadcrumb">
          <button type="button" onClick={() => onNavigate('leads')} className="shrink-0 font-semibold text-ink-3 hover:text-ink">
            {t('crmLeads.rec.all')}
          </button>
          <ChevronRight size={14} className="shrink-0 text-ink-4" />
          <h1 className="truncate text-[15px] font-bold tracking-[-0.01em] text-ink">
            {lead.name}
            {lead.company ? <span className="font-semibold text-ink-3"> · {lead.company}</span> : null}
          </h1>
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          {status === 'open' && (
            <>
              <Locked ok={canEdit} why={deny('contacts', 'edit')}>
                <Btn icon={UserCheck} onClick={() => setModal('convert')} className="!h-9 !px-4">
                  {t('crmLeads.rec.convert')}
                </Btn>
              </Locked>
              <Locked ok={canEdit} why={deny('contacts', 'edit')}>
                <Btn variant="soft" icon={Ban} onClick={() => setModal('disqualify')}>
                  {t('crmLeads.rec.disqualify')}
                </Btn>
              </Locked>
            </>
          )}
          {status === 'disqualified' && (
            <Locked ok={canEdit} why={deny('contacts', 'edit')}>
              <Btn variant="soft" icon={RotateCcw} onClick={reopen}>
                {t('crmLeads.rec.reopen')}
              </Btn>
            </Locked>
          )}
          {status !== 'converted' && (
            <Locked ok={can('contacts', 'delete')} why={deny('contacts', 'delete')}>
              <Btn variant="soft" icon={Trash2} onClick={() => setModal('delete')} className="text-[#d24545]">
                {t('crmLeads.rec.delete')}
              </Btn>
            </Locked>
          )}
        </div>
      </Reveal>

      <Reveal i={1}>
        <StageBar lead={lead} editable={editable} onStage={setStage} />
      </Reveal>

      {status !== 'open' && (
        <Reveal i={1} className={cx('rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium', status === 'converted' ? 'bg-brand-50 text-brand-800' : 'bg-[#eef0ef] text-ink-2')}>
          {status === 'converted'
            ? t('crmLeads.rec.convertedBanner', { date: fmt.date(`${lead.converted.at}T00:00:00`), name: repById(lead.converted.by).name })
            : t('crmLeads.rec.disqualifiedBanner', { date: fmt.date(`${lead.disqualified.at}T00:00:00`), reason: t(`crmLeads.reason.${lead.disqualified.reason}`) })}
        </Reveal>
      )}
      {status === 'open' && leadStageOf(lead) === 'qualified' && <Reveal i={1} className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-[12.5px] font-medium text-brand-800">{t('crmLeads.rec.qualifiedHint')}</Reveal>}

      <Reveal
        i={2}
        className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:[grid-template-areas:'card_main'_'other_main'] xl:grid-cols-[260px_minmax(0,1fr)_290px] xl:grid-rows-1 xl:[grid-template-areas:'card_main_other']"
      >
        <div className="lg:[grid-area:card]">
          <ContactCard lead={lead} editable={editable} save={(p) => save(p)} />
        </div>
        <div className="min-w-0 space-y-3 lg:[grid-area:main]">
          <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-[11.5px] font-semibold text-ink-3">{t('crmLeads.rec.headline')}</span>
              <div className="flex h-10 items-center gap-2">
                <Pill tone={status === 'open' ? 'amber' : status === 'converted' ? 'green' : 'grey'}>{t(`crmLeads.status.${status}`)}</Pill>
                {status === 'open' && <span className="text-[12.5px] font-semibold text-ink-2">{t(`crmLeads.stage.${leadStageOf(lead)}`)}</span>}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-[11.5px] font-semibold text-ink-3">{t('crmLeads.rec.rating')}</span>
              <Segmented
                size="sm"
                value={lead.rating || ''}
                onChange={(v) => editable && save({ rating: v })}
                className={cx('bg-[#eef0ef]', !editable && 'pointer-events-none opacity-70')}
                options={RATINGS.map((r) => ({ value: r, label: t(`crmLeads.rating.${r}`) }))}
              />
            </div>
          </Card>
          <div className="scroll-x -mx-1 overflow-x-auto px-1 py-1">
            <Segmented size="sm" value={tab} onChange={setTab} className="bg-[#f1f3f2]" options={['activity', 'converted'].map((k) => ({ value: k, label: t(`crmLeads.rec.tab.${k}`) }))} />
          </div>
          {tab === 'activity' ? (
            <Timeline
              lead={lead}
              items={items}
              canLog={canEdit}
              canTask={canTask}
              onLog={log}
              onTask={() => openModal('task', { prefill: { contact: lead.id, title: '' } })}
              onNavigate={onNavigate}
              tf={state.settings.timeFormat}
            />
          ) : lead.converted ? (
            <Card className="space-y-2 p-3" data-converted>
              {[
                { icon: UserRound, label: t('crmLeads.rec.convContact'), value: lead.name, meta: lead.title, cta: t('crmLeads.rec.openContact'), go: () => onNavigate('contacts', { contact: lead.id }), ok: can('contacts') },
                { icon: Building2, label: t('crmLeads.rec.convCompany'), value: lead.company, meta: lead.industry, cta: t('crmLeads.rec.openCompanies'), go: () => onNavigate('companies', { company: lead.company }), ok: can('companies') },
                deal
                  ? { icon: SquareKanban, label: t('crmLeads.rec.convDeal'), value: deal.name, meta: `${STAGE_META[deal.stage].label} · ${fmtK(deal.value, 1)}`, cta: t('crmLeads.rec.openDeals'), go: () => onNavigate('deals', { deal: deal.id }), ok: can('deals') }
                  : { icon: SquareKanban, label: t('crmLeads.rec.convDeal'), value: t('crmLeads.rec.noDeal'), ok: false },
              ].map((r) => (
                <div key={r.label} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 shadow-chip">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <r.icon size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-ink-4">{r.label}</span>
                    <span className="block truncate text-[13px] font-semibold text-ink">{r.value}</span>
                    {r.meta && <span className="block truncate text-[11.5px] text-ink-4">{r.meta}</span>}
                  </span>
                  {r.ok && r.cta && (
                    <button type="button" onClick={r.go} className="h-8 shrink-0 rounded-full bg-soft px-3 text-[11.5px] font-bold text-brand-700 hover:bg-brand-50">
                      {r.cta}
                    </button>
                  )}
                </div>
              ))}
            </Card>
          ) : (
            <Card>
              <Empty icon={UserCheck} title={t('crmLeads.rec.convertedNone')} text={t('crmLeads.rec.convertedNoneText')} />
            </Card>
          )}
        </div>
        <div className="lg:[grid-area:other]">
          <OtherInfo lead={lead} editable={editable} save={(p) => save(p)} reps={ownerReps} lastActivity={lastActivity} tf={state.settings.timeFormat} />
        </div>
      </Reveal>

      <ConvertModal open={modal === 'convert'} onClose={() => setModal(null)} lead={lead} canDeal={can('deals', 'create')} reps={ownerReps} onConvert={convert} />
      <DisqualifyModal open={modal === 'disqualify'} onClose={() => setModal(null)} lead={lead} onDisqualify={disqualify} />
      <DeleteModal open={modal === 'delete'} onClose={() => setModal(null)} lead={lead} blocked={blocked} onDelete={remove} />
    </div>
  );
}
