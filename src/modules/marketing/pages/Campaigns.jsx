// Campaigns: plan with a segment and budget, send to the consented audience, record the revenue it brought.
import { Plus, Send } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, useCreateFlag } from '../../../ui/modkit';
import { Btn, PageHeader } from '../../../ui/ui';
import { audience, cpl, funnel, roi } from '../logic';
import { CHANNELS, CP_STATUS, useMk, useMkActions } from '../store';

export default function Campaigns({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useMkActions();
  const campaigns = useMk((s) => s.campaigns);
  const segments = useMk((s) => s.segments);
  const leads = useMk((s) => s.leads);
  const [rev, setRev] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('marketing', 'campaigns', 'edit');
  const money = (n) => fmtMoney(n, md.business.currency);
  const reach = (c) => audience(leads, segments.find((s) => s.id === c.segment)).length;
  return (
    <Screen>
      <PageHeader eyebrow={t('marketing.name')} title={t('marketing.cp.title')} subtitle={t('marketing.cp.subtitle')} actions={access.can('marketing', 'campaigns', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('marketing.cp.new')}</Btn>} />
      <div className="mt-5">
        <DataTable exportName="campaigns.csv" rows={campaigns} onRow={can && ((c) => c.status === 'done') ? (c) => c.status === 'done' && setRev(c) : undefined} columns={[
          { key: 'name', label: t('marketing.col.name') }, { key: 'channel', label: t('marketing.col.channel'), get: (c) => t(`marketing.ch.${c.channel}`) },
          { key: 'status', label: t('marketing.col.status'), render: (c) => <Status map={CP_STATUS} value={c.status} /> }, { key: 'sent', label: t('marketing.cp.sent'), right: true },
          { key: 'open', label: t('marketing.cp.open'), right: true, get: (c) => funnel(c).openRate, render: (c) => `${funnel(c).openRate}%` }, { key: 'click', label: t('marketing.cp.click'), right: true, get: (c) => funnel(c).clickRate, render: (c) => `${funnel(c).clickRate}%` },
          { key: 'leads', label: t('marketing.col.leads'), right: true }, { key: 'cpl', label: t('marketing.dash.cpl'), right: true, get: (c) => cpl(c) ?? 0, render: (c) => (cpl(c) == null ? '—' : money(cpl(c))) }, { key: 'roi', label: 'ROI', right: true, get: (c) => roi(c) ?? 0, render: (c) => (roi(c) == null ? '—' : `${roi(c)}%`) },
          { key: 'go', label: '', hide: true, render: (c) => can && c.status === 'draft' ? <Btn variant="soft" icon={Send} onClick={(e) => { e.stopPropagation(); act.send(c.id); }}>{t('marketing.cp.send', { n: reach(c) })}</Btn> : null },
        ]} />
      </div>
      <RecordModal open={create} onClose={() => setCreate(false)} title={t('marketing.cp.new')} value={{ channel: 'email' }} onSave={act.saveCampaign}
        fields={[{ key: 'name', label: t('marketing.col.name'), required: true, span: 2 }, { key: 'channel', label: t('marketing.col.channel'), type: 'select', options: CHANNELS.map((c) => ({ value: c, label: t(`marketing.ch.${c}`) })) }, { key: 'segment', label: t('marketing.seg.title'), type: 'select', options: [{ value: '', label: t('marketing.cp.everyone') }, ...segments.map((s) => ({ value: s.id, label: s.name }))] }, { key: 'budget', label: t('marketing.cp.budget'), type: 'number', required: true }]} />
      <RecordModal open={!!rev} onClose={() => setRev(null)} title={`${rev?.name} · ${t('marketing.cp.revenue')}`} value={rev || {}} onSave={(f) => act.recordRevenue(rev.id, f.revenue)} fields={[{ key: 'revenue', label: t('marketing.cp.revenue'), type: 'number', required: true }]} />
    </Screen>
  );
}
