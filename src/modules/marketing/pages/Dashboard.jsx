// Marketing overview: leads, MQLs, active spend, cost per lead and return on investment across campaigns.
import { Coins, Megaphone, Target, UserPlus, Users } from 'lucide-react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { sum } from '../../../ui/kitlib.js';
import Kpi from '../../../ui/Kpi';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { PageHeader } from '../../../ui/ui';
import { cpl, roi } from '../logic';
import { CP_STATUS, useMk } from '../store';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const md = useMasterData();
  const leads = useMk((s) => s.leads);
  const campaigns = useMk((s) => s.campaigns);
  const done = campaigns.filter((c) => c.status === 'done');
  const spend = sum(done, (c) => c.spend);
  const revenue = sum(done, (c) => c.revenue);
  const money = (n) => fmtMoney(n, md.business.currency);
  return (
    <Screen>
      <PageHeader eyebrow={t('marketing.name')} title={t('marketing.dash.title')} subtitle={t('marketing.dash.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Users} label={t('marketing.dash.leads')} value={leads.length} />
        <Kpi icon={Target} label="MQL" value={leads.filter((l) => l.status === 'mql').length} />
        <Kpi icon={Megaphone} label={t('marketing.dash.spend')} value={money(spend)} />
        <Kpi icon={UserPlus} label={t('marketing.dash.cpl')} value={sum(done, (c) => c.leads) ? money(Math.round(spend / sum(done, (c) => c.leads))) : '—'} />
        <Kpi icon={Coins} label="ROI" value={spend ? Math.round(((revenue - spend) / spend) * 100) : '—'} unit="%" />
      </div>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('marketing.dash.campaigns')}</p>
      <DataTable rows={campaigns} onRow={() => onNavigate('marketing-campaigns')} columns={[{ key: 'name', label: t('marketing.col.name') }, { key: 'channel', label: t('marketing.col.channel'), get: (c) => t(`marketing.ch.${c.channel}`) }, { key: 'status', label: t('marketing.col.status'), render: (c) => <Status map={CP_STATUS} value={c.status} /> }, { key: 'leads', label: t('marketing.col.leads'), right: true }, { key: 'cpl', label: t('marketing.dash.cpl'), right: true, get: (c) => cpl(c) ?? 0, render: (c) => (cpl(c) == null ? '—' : money(cpl(c))) }, { key: 'roi', label: 'ROI', right: true, get: (c) => roi(c) ?? 0, render: (c) => (roi(c) == null ? '—' : `${roi(c)}%`) }]} />
    </Screen>
  );
}
