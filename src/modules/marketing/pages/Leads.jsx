// Leads: capture with consent, score and grade, MQL announcement to CRM, unsubscribe; scoring rules on a second tab.
import { Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Tabs, useCreateFlag } from '../../../ui/modkit';
import { Btn, PageHeader, Pill } from '../../../ui/ui';
import { grade, leadScore } from '../logic';
import { SOURCES, useMk, useMkActions } from '../store';

const FIELDS = ['role', 'size', 'visits', 'source', 'status'];
const OPS = ['=', '!=', '>=', '<=', 'in', 'has'];

export default function Leads({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useMkActions();
  const leads = useMk((s) => s.leads);
  const rules = useMk((s) => s.rules);
  const mql = useMk((s) => s.settings.mql);
  const [tab, setTab] = useState('leads');
  const [edit, setEdit] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('marketing', 'leads', 'edit');
  const tone = { hot: 'red', warm: 'amber', cold: 'grey' };
  return (
    <Screen>
      <PageHeader eyebrow={t('marketing.name')} title={t('marketing.leads.title')} subtitle={t('marketing.leads.subtitle', { mql })} actions={<div className="flex gap-2">{can && <Btn variant="soft" icon={RefreshCw} onClick={act.rescore}>{t('marketing.leads.rescore')}</Btn>}{access.can('marketing', 'leads', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('marketing.leads.new')}</Btn>}</div>} />
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'leads', label: t('marketing.leads.tab') }, { value: 'rules', label: t('marketing.leads.rules') }]} /></div>
      <div className="mt-4">
        {tab === 'leads' ? (
          <DataTable exportName="leads.csv" search={(l) => `${l.name} ${l.company} ${l.email}`} rows={leads} columns={[
            { key: 'name', label: t('marketing.col.name') }, { key: 'company', label: t('marketing.leads.company') }, { key: 'source', label: t('marketing.leads.source') }, { key: 'role', label: t('marketing.leads.role') },
            { key: 'score', label: t('marketing.leads.score'), right: true, get: (l) => leadScore(l, rules), render: (l) => <Pill tone={tone[grade(leadScore(l, rules), mql)]}>{leadScore(l, rules)}</Pill> },
            { key: 'status', label: t('marketing.col.status'), get: (l) => (l.unsubscribed ? 'unsub' : l.status), render: (l) => (l.unsubscribed ? <Pill tone="grey">{t('marketing.leads.unsub')}</Pill> : <Pill tone={l.status === 'mql' ? 'green' : 'blue'}>{l.status === 'mql' ? 'MQL' : t('marketing.leads.new_')}</Pill>) },
            { key: 'consent', label: t('marketing.leads.consent'), get: (l) => (l.consent ? 1 : 0), render: (l) => (l.consent ? '✓' : '—') },
            { key: 'act', label: '', hide: true, render: (l) => can && l.consent && !l.unsubscribed ? <Btn variant="ghost" onClick={() => act.unsubscribe(l.id)}>{t('marketing.leads.unsubscribe')}</Btn> : null },
          ]} />
        ) : (
          <>
            <DataTable rows={rules} onRow={can ? setEdit : undefined} columns={[{ key: 'field', label: t('marketing.rule.field') }, { key: 'op', label: t('marketing.rule.op') }, { key: 'value', label: t('marketing.rule.value') }, { key: 'points', label: t('marketing.rule.points'), right: true }]} />
            {can && <div className="mt-3"><Btn variant="soft" icon={Plus} onClick={() => setEdit({ field: 'size', op: '>=', points: 10 })}>{t('marketing.rule.new')}</Btn></div>}
          </>
        )}
      </div>
      <RecordModal open={create} onClose={() => setCreate(false)} title={t('marketing.leads.new')} value={{ source: 'web', role: 'manager', consent: true, size: 50, visits: 1 }} onSave={act.capture}
        fields={[{ key: 'name', label: t('marketing.col.name'), required: true }, { key: 'company', label: t('marketing.leads.company'), required: true }, { key: 'email', label: 'Email' }, { key: 'source', label: t('marketing.leads.source'), type: 'select', options: SOURCES.map((s) => ({ value: s, label: s })) }, { key: 'role', label: t('marketing.leads.role'), type: 'select', options: ['director', 'manager', 'staff'].map((s) => ({ value: s, label: s })) }, { key: 'size', label: t('marketing.leads.size'), type: 'number' }, { key: 'visits', label: t('marketing.leads.visits'), type: 'number' }, { key: 'consent', label: t('marketing.leads.consentText'), type: 'select', options: [{ value: true, label: t('marketing.leads.yes') }, { value: false, label: t('marketing.leads.no') }] }]} />
      <RecordModal open={!!edit} onClose={() => setEdit(null)} title={t('marketing.rule.new')} value={edit || {}} onSave={act.saveRule}
        fields={[{ key: 'field', label: t('marketing.rule.field'), type: 'select', options: FIELDS.map((s) => ({ value: s, label: s })) }, { key: 'op', label: t('marketing.rule.op'), type: 'select', options: OPS.map((s) => ({ value: s, label: s })) }, { key: 'value', label: t('marketing.rule.value'), required: true }, { key: 'points', label: t('marketing.rule.points'), type: 'number', required: true }]} />
    </Screen>
  );
}
