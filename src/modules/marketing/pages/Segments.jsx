// Segments: rule-based audiences with a live count (consent and unsubscribe already removed).
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, RecordModal, Screen, useCreateFlag } from '../../../ui/modkit';
import { Btn, PageHeader } from '../../../ui/ui';
import { audience, inSegment } from '../logic';
import { useMk, useMkActions } from '../store';

const FIELDS = ['role', 'size', 'visits', 'source', 'status'];
const OPS = ['=', '!=', '>=', '<=', 'in', 'has'];

export default function Segments({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useMkActions();
  const segments = useMk((s) => s.segments);
  const leads = useMk((s) => s.leads);
  const [edit, setEdit] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('marketing', 'segments', 'edit');
  const flat = (g) => ({ id: g.id, name: g.name, ...Object.fromEntries((g.rules || []).flatMap((r, i) => [[`f${i}`, r.field], [`o${i}`, r.op], [`v${i}`, r.value]])) });
  const unflat = (f) => ({ id: f.id, name: f.name, rules: [0, 1].filter((i) => f[`f${i}`] && f[`v${i}`] !== undefined && f[`v${i}`] !== '').map((i) => ({ field: f[`f${i}`], op: f[`o${i}`] || '=', value: f[`v${i}`] })) });
  const sel = (key, label, list) => ({ key, label, type: 'select', options: [{ value: '', label: '—' }, ...list.map((s) => ({ value: s, label: s }))] });
  return (
    <Screen>
      <PageHeader eyebrow={t('marketing.name')} title={t('marketing.seg.title')} subtitle={t('marketing.seg.subtitle')} actions={access.can('marketing', 'segments', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('marketing.seg.new')}</Btn>} />
      <div className="mt-5">
        <DataTable rows={segments} onRow={can ? (g) => setEdit(flat(g)) : undefined} columns={[{ key: 'name', label: t('marketing.col.name') }, { key: 'rules', label: t('marketing.seg.rules'), get: (g) => g.rules.map((r) => `${r.field} ${r.op} ${r.value}`).join(' & ') }, { key: 'match', label: t('marketing.seg.match'), right: true, get: (g) => leads.filter((l) => inSegment(l, g)).length }, { key: 'reach', label: t('marketing.seg.reach'), right: true, get: (g) => audience(leads, g).length }]} />
      </div>
      <RecordModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} title={t('marketing.seg.new')} value={edit || { f0: 'role', o0: 'in' }} onSave={(f) => act.saveSegment(unflat(f))}
        fields={[{ key: 'name', label: t('marketing.col.name'), required: true, span: 2 }, sel('f0', t('marketing.rule.field'), FIELDS), sel('o0', t('marketing.rule.op'), OPS), { key: 'v0', label: t('marketing.rule.value'), required: true }, sel('f1', `${t('marketing.rule.field')} 2`, FIELDS), sel('o1', t('marketing.rule.op'), OPS), { key: 'v1', label: t('marketing.rule.value') }]} />
    </Screen>
  );
}
