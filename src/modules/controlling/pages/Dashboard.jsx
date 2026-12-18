// Controlling overview: budget used by cost centre, categories near or over budget, committed spend.
import { AlertTriangle, Coins, Gauge, Landmark } from 'lucide-react';
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useMasterData } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import { sum } from '../../../ui/kitlib.js';
import Kpi from '../../../ui/Kpi';
import { Screen } from '../../../ui/modkit';
import { Card, CardTitle, PageHeader, Pill } from '../../../ui/ui';
import { budgetCheck } from '../logic';
import { CATEGORIES, position, useCo } from '../store';

export default function Dashboard() {
  const { t } = useI18n();
  const md = useMasterData();
  const s = useCo((x) => x);
  const money = (n) => fmtMoney(n, md.business.currency);
  const rows = useMemo(() => s.centres.map((c) => { const ps = CATEGORIES.map((k) => position(s, c.id, k)); return { c, budget: sum(ps.map((p) => p.budget)), actual: sum(ps.map((p) => p.actual)), committed: sum(ps.map((p) => p.committed)) }; }), [s.centres, s.budgets, s.postings, s.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const risky = useMemo(() => s.centres.flatMap((c) => CATEGORIES.map((k) => ({ c, k, p: position(s, c.id, k) })).filter((x) => x.p.budget).map((x) => ({ ...x, r: budgetCheck({ ...x.p, request: 0, warnAt: s.settings.warnAt }) })).filter((x) => x.r.status !== 'ok')), [s.centres, s.budgets, s.postings, s.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const budget = sum(rows.map((r) => r.budget));
  const actual = sum(rows.map((r) => r.actual));
  const committed = sum(rows.map((r) => r.committed));
  return (
    <Screen>
      <PageHeader eyebrow={t('controlling.name')} title={t('controlling.dash.title')} subtitle={t('controlling.dash.subtitle', { year: s.settings.year })} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Landmark} label={t('controlling.dash.budget')} value={money(budget)} />
        <Kpi icon={Coins} label={t('controlling.dash.actual')} value={money(actual)} />
        <Kpi icon={Gauge} label={t('controlling.dash.committed')} value={money(committed)} />
        <Kpi icon={AlertTriangle} label={t('controlling.dash.risky')} value={risky.length} down={risky.length > 0} />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5"><CardTitle title={t('controlling.dash.byCentre')} />
          <div className="mt-3 space-y-3">{rows.map((r) => <MeterRow key={r.c.id} label={`${r.c.code} ${r.c.name}`} value={r.actual + r.committed} max={Math.max(r.budget, r.actual + r.committed) || 1} right={`${r.budget ? Math.round(((r.actual + r.committed) / r.budget) * 100) : 0}%`} />)}</div>
        </Card>
        <Card className="p-5"><CardTitle title={t('controlling.dash.watch')} />
          <div className="mt-3 space-y-2 text-[13px]">{risky.length === 0 && <p className="text-ink-3">{t('controlling.dash.allOk')}</p>}{risky.map((x) => <p key={`${x.c.id}${x.k}`}><Pill tone={x.r.status === 'block' ? 'red' : 'amber'}>{x.r.use}%</Pill> {x.c.name} · {t(`controlling.cat.${x.k}`)} <span className="text-ink-3">({personById(x.c.owner)?.name})</span></p>)}</div>
        </Card>
      </div>
    </Screen>
  );
}
