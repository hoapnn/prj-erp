// Master data quality: duplicate Tax IDs and codes, near-duplicate names, naming rules, and a check before creating.
import { CopyX, FileWarning, ScanSearch } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { DataTable } from '../../../ui/modkit';
import { Card, CardTitle, Field, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { checkNew, mdmReport } from '../mdm';
import '../messages.mdm';

export default function Mdm() {
  const { t } = useI18n();
  const md = useMasterData();
  const issues = useMemo(() => mdmReport({ partners: md.partners, products: md.products }), [md.partners, md.products]);
  const [f, setF] = useState({ kind: 'partner', name: '', taxCode: '', code: '' });
  const res = f.name || f.taxCode || f.code ? checkNew({ ...f, partners: md.partners, products: md.products }) : null;
  const sev = { taxDup: 'red', codeDup: 'red', taxFormat: 'red', taxMissing: 'amber', taxChecksum: 'amber', nameSimilar: 'amber' };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('shell.nav.adminOverview')} title={t('mdm.title')} subtitle={t('mdm.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={CopyX} label={t('mdm.kDup')} value={issues.filter((i) => ['taxDup', 'codeDup'].includes(i.type)).length} down />
        <Kpi icon={FileWarning} label={t('mdm.kTax')} value={issues.filter((i) => ['taxFormat', 'taxMissing', 'taxChecksum'].includes(i.type)).length} />
        <Kpi icon={ScanSearch} label={t('mdm.kSimilar')} value={issues.filter((i) => i.type === 'nameSimilar').length} />
      </div>
      <Card className="mt-6 max-w-2xl p-5">
        <CardTitle title={t('mdm.checkTitle')} />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label={t('mdm.kind')}><select className={inputCls} aria-label={t('mdm.kind')} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="partner">{t('mdm.partner')}</option><option value="item">{t('mdm.item')}</option></select></Field>
          <Field label={t('mdm.name')}><input className={inputCls} aria-label={t('mdm.name')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          {f.kind === 'partner' ? <Field label={t('mdm.taxCode')}><input className={inputCls} aria-label={t('mdm.taxCode')} value={f.taxCode} onChange={(e) => setF({ ...f, taxCode: e.target.value })} /></Field> : <Field label={t('mdm.code')}><input className={inputCls} aria-label={t('mdm.code')} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>}
        </div>
        {res && (
          <div className="mt-3 space-y-1 text-[13px]" data-testid="mdm-result">
            <p><Pill tone={res.ok ? 'green' : 'red'}>{res.ok ? t('mdm.canCreate') : t('mdm.blocked')}</Pill></p>
            {res.block.map((b, i) => <p key={`b${i}`} className="text-red-700">{t(`mdm.rule.${b.rule}`, { with: b.with || '' })}</p>)}
            {res.warn.map((b, i) => <p key={`w${i}`} className="text-amber-700">{t(`mdm.rule.${b.rule}`, { with: b.with || '' })}</p>)}
          </div>
        )}
        <p className="mt-3 text-[12px] text-ink-3">{t('mdm.naming')}</p>
      </Card>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('mdm.issues')}</p>
      <DataTable exportName="mdm-issues.csv" rows={issues} rowKey={(i) => `${i.type}${i.key}${i.ids.join()}`} empty={t('mdm.none')} columns={[{ key: 'type', label: t('mdm.type'), get: (i) => t(`mdm.type_.${i.type}`), render: (i) => <Pill tone={sev[i.type]}>{t(`mdm.type_.${i.type}`)}</Pill> }, { key: 'key', label: t('mdm.key') }, { key: 'names', label: t('mdm.records'), get: (i) => i.names.join(' · ') }]} />
    </div>
  );
}
