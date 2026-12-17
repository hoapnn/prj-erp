// Customer risk: churn score (silence, falling orders, late payment) and credit grade with a suggested limit.
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { DataTable, Screen } from '../../../ui/modkit';
import { PageHeader, Pill } from '../../../ui/ui';
import { churnRisk, creditRisk } from '../logic';
import { useIns } from '../store';

export default function Risk() {
  const { t } = useI18n();
  const md = useMasterData();
  const customers = useIns((s) => s.customers);
  const money = (n) => fmtMoney(n, md.business.currency);
  const rows = useMemo(() => customers.map((c) => ({ ...c, churn: churnRisk(c), credit: creditRisk(c) })).sort((a, b) => b.churn.score - a.churn.score), [customers]);
  const tone = { high: 'red', medium: 'amber', low: 'green' };
  const gt = { A: 'green', B: 'blue', C: 'amber', D: 'red' };
  return (
    <Screen>
      <PageHeader eyebrow={t('insight.name')} title={t('insight.risk.title')} subtitle={t('insight.risk.subtitle')} />
      <div className="mt-5">
        <DataTable exportName="customer-risk.csv" rows={rows} columns={[
          { key: 'name', label: t('insight.risk.customer') }, { key: 'days', label: t('insight.risk.silence'), right: true, get: (r) => r.daysSinceOrder },
          { key: 'churn', label: t('insight.risk.churn'), right: true, get: (r) => r.churn.score, render: (r) => <Pill tone={tone[r.churn.level]}>{r.churn.score} · {t(`insight.risk.${r.churn.level}`)}</Pill> },
          { key: 'balance', label: t('insight.risk.balance'), right: true, render: (r) => money(r.balance) }, { key: 'use', label: t('insight.risk.use'), right: true, get: (r) => r.credit.use, render: (r) => `${r.credit.use}%` },
          { key: 'od', label: t('insight.risk.overdue'), right: true, get: (r) => r.avgOverdueDays },
          { key: 'grade', label: t('insight.risk.grade'), get: (r) => r.credit.grade, render: (r) => <Pill tone={gt[r.credit.grade]}>{r.credit.grade}</Pill> },
          { key: 'sug', label: t('insight.risk.suggested'), right: true, get: (r) => r.credit.suggested, render: (r) => money(r.credit.suggested) },
        ]} />
      </div>
    </Screen>
  );
}
