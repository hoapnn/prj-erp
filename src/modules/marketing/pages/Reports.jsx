// Marketing reports: ROI by channel and revenue attribution over the touches that led to a sale (first / last / linear).
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { groupBy, sum } from '../../../ui/kitlib.js';
import { DataTable, Screen } from '../../../ui/modkit';
import { PageHeader } from '../../../ui/ui';
import { attribute } from '../logic';
import { useMk, useMkActions } from '../store';

export default function Reports() {
  const { t } = useI18n();
  const md = useMasterData();
  const access = useAccess();
  const act = useMkActions();
  const campaigns = useMk((s) => s.campaigns);
  const touches = useMk((s) => s.touches);
  const model = useMk((s) => s.settings.model);
  const money = (n) => fmtMoney(n, md.business.currency);
  const byChannel = Object.entries(groupBy(campaigns.filter((c) => c.status === 'done'), (c) => c.channel)).map(([k, v]) => { const spend = sum(v, (c) => c.spend); const revenue = sum(v, (c) => c.revenue); return { k, n: v.length, spend, leads: sum(v, (c) => c.leads), revenue, roi: spend ? Math.round(((revenue - spend) / spend) * 100) : null }; });
  const attr = useMemo(() => { const out = {}; for (const x of touches) for (const [c, v] of Object.entries(attribute(x.campaigns, x.revenue, model))) out[c] = (out[c] || 0) + v; return Object.entries(out).map(([id, v]) => ({ id, name: campaigns.find((c) => c.id === id)?.name || id, revenue: v })).sort((a, b) => b.revenue - a.revenue); }, [touches, model, campaigns]);
  return (
    <Screen>
      <PageHeader eyebrow={t('marketing.name')} title={t('marketing.rep.title')} subtitle={t('marketing.rep.subtitle')} />
      <div className="mt-5"><DataTable exportName="marketing-channels.csv" rows={byChannel} rowKey={(r) => r.k} columns={[{ key: 'k', label: t('marketing.col.channel'), get: (r) => t(`marketing.ch.${r.k}`) }, { key: 'n', label: t('marketing.rep.campaigns'), right: true }, { key: 'spend', label: t('marketing.dash.spend'), right: true, render: (r) => money(r.spend) }, { key: 'leads', label: t('marketing.col.leads'), right: true }, { key: 'revenue', label: t('marketing.cp.revenue'), right: true, render: (r) => money(r.revenue) }, { key: 'roi', label: 'ROI', right: true, render: (r) => (r.roi == null ? '—' : `${r.roi}%`) }]} /></div>
      <div className="mb-2 mt-6 flex items-center gap-3"><p className="text-[13px] font-bold text-ink">{t('marketing.rep.attr')}</p>
        <select aria-label={t('marketing.rep.model')} className="h-8 rounded-full border border-black/10 bg-white px-3 text-[12.5px]" value={model} disabled={!access.can('marketing', 'reports', 'view')} onChange={(e) => act.setModel(e.target.value)}>{['first', 'last', 'linear'].map((m) => <option key={m} value={m}>{t(`marketing.rep.${m}`)}</option>)}</select></div>
      <DataTable rows={attr} columns={[{ key: 'name', label: t('marketing.col.name') }, { key: 'revenue', label: t('marketing.cp.revenue'), right: true, render: (r) => money(r.revenue) }]} />
    </Screen>
  );
}
